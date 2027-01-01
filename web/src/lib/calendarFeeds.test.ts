import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const calendarEvents = vi.fn(async (_from: string, _to: string) => ({
  events: [{ id: 'e1', subscriptionId: 's1', uid: 'u', summary: 'Team sync', location: '', start: { date: '2026-10-19', time: '10:00', tz: 'Europe/Berlin' }, end: { date: '2026-10-19', time: '11:00', tz: 'Europe/Berlin' }, allDay: false, free: false }],
  subscriptions: [{ id: 's1', name: 'Work', color: '#3b82f6', enabled: true, lastSuccessAt: 1 }],
}))
const feedsSwitch = vi.fn(async () => ({ enabled: true }))
const syncSwitch = vi.fn(async () => ({ enabled: false }))
vi.mock('./api', () => ({
  api: {
    calendarEvents: (from: string, to: string) => calendarEvents(from, to),
    calendarFeedsSwitch: { get: () => feedsSwitch() },
    calendarSyncSwitch: { get: () => syncSwitch() },
  },
}))

import { cachedWindow, covers, ensureEventsFor, ensureSearchEvents, eventsStatus, fetchRange, holdShownRange, refreshEvents, requestRanges, setShowEvents, showEvents } from './calendarFeeds'
import { clearLocalData, db, useDatabase } from './db'

let n = 0
beforeEach(() => {
  useDatabase(`calfeeds-${Date.now()}-${n++}`)
  calendarEvents.mockClear()
  feedsSwitch.mockResolvedValue({ enabled: true })
  syncSwitch.mockResolvedValue({ enabled: false })
})

describe('calendar events cache (5.1, 5.2)', () => {
  const week = { from: '2026-10-19', to: '2026-10-25' }

  it('fetches the range ± 28 days, stores rows and the window, and sign-out empties them', async () => {
    await ensureEventsFor(week)
    expect(calendarEvents).toHaveBeenCalledWith('2026-09-21', '2026-11-22')
    expect(await db.calendarEvents.count()).toBe(1)
    expect(await db.calendarSubscriptions.count()).toBe(1)
    expect(covers(await cachedWindow(), week)).toBe(true)
    await clearLocalData()
    expect(await db.calendarEvents.count()).toBe(0)
    expect(await db.calendarSubscriptions.count()).toBe(0)
  })

  it('makes no request inside a fresh window, refreshes a 10-minute-old one, fetches outside it', async () => {
    await ensureEventsFor(week)
    calendarEvents.mockClear()
    const win = (await cachedWindow())!
    await ensureEventsFor(week, win.fetchedAt + 60_000)
    expect(calendarEvents).not.toHaveBeenCalled()
    await ensureEventsFor(week, win.fetchedAt + 11 * 60_000)
    expect(calendarEvents).toHaveBeenCalledTimes(1)
    await ensureEventsFor({ from: '2027-03-01', to: '2027-03-07' })
    expect(calendarEvents).toHaveBeenLastCalledWith('2027-02-01', '2027-04-04')
  })

  it('keeps the cache when the API fails', async () => {
    await refreshEvents(week)
    calendarEvents.mockRejectedValueOnce(new TypeError('offline'))
    expect(await refreshEvents(week)).toBe(false)
    expect(await db.calendarEvents.count()).toBe(1)
  })

  it('asks nothing while feeds and sync are both off, empties the cache, and asks again once one is on', async () => {
    await refreshEvents(week)
    expect(await db.calendarEvents.count()).toBe(1)
    calendarEvents.mockClear()
    feedsSwitch.mockResolvedValue({ enabled: false })
    expect(await refreshEvents(week)).toBe(false)
    await ensureEventsFor(week)
    expect(calendarEvents).not.toHaveBeenCalled()
    expect(await db.calendarEvents.count()).toBe(0)
    expect(await db.calendarSubscriptions.count()).toBe(0)
    expect(await cachedWindow()).toBeNull()
    syncSwitch.mockResolvedValue({ enabled: true })
    await ensureEventsFor(week)
    expect(calendarEvents).toHaveBeenCalledTimes(1)
    expect(await db.calendarEvents.count()).toBe(1)
  })

  it('still asks for events when the switches cannot be read, and keeps the cache if that fails too', async () => {
    await refreshEvents(week)
    calendarEvents.mockClear()
    feedsSwitch.mockRejectedValueOnce(new TypeError('offline'))
    expect(await refreshEvents(week)).toBe(true)
    expect(calendarEvents).toHaveBeenCalledTimes(1)
    feedsSwitch.mockRejectedValueOnce(new TypeError('offline'))
    calendarEvents.mockRejectedValueOnce(new TypeError('offline'))
    expect(await refreshEvents(week)).toBe(false)
    expect(await db.calendarEvents.count()).toBe(1)
  })

  it('reports the status and keeps the toggle per device', async () => {
    expect(eventsStatus(null, week)).toBe('missing')
    expect(eventsStatus({ from: '2026-10-01', to: '2026-10-31', fetchedAt: 0 }, week, 60_000)).toBe('fresh')
    expect(eventsStatus({ from: '2026-10-01', to: '2026-10-31', fetchedAt: 0 }, week, 11 * 60_000)).toBe('stale')
    expect(fetchRange({ from: '2026-10-01', to: '2026-11-30' })).toEqual({ from: '2026-09-16', to: '2026-12-16' })
    expect(await showEvents()).toBe(true)
    await setShowEvents(false)
    expect(await showEvents()).toBe(false)
  })

  it('fetches a year (the Year view) in pieces the server accepts, keeping an event in two pieces once', async () => {
    const year = { from: '2026-01-01', to: '2026-12-31' }
    expect(fetchRange(year)).toEqual(year)
    expect(fetchRange({ from: '2026-01-01', to: '2027-06-30' })).toEqual({ from: '2026-01-01', to: '2027-01-31' })
    expect(requestRanges(year)).toEqual([
      { from: '2026-01-01', to: '2026-04-02' }, { from: '2026-04-03', to: '2026-07-03' },
      { from: '2026-07-04', to: '2026-10-03' }, { from: '2026-10-04', to: '2026-12-31' },
    ])
    await ensureEventsFor(year)
    expect(calendarEvents.mock.calls.map(([from, to]) => [from, to])).toEqual(requestRanges(year).map((r) => [r.from, r.to]))
    // The mock answers every piece with the same event: it is stored once.
    expect(await db.calendarEvents.count()).toBe(1)
    expect(covers(await cachedWindow(), year)).toBe(true)
  })
})

describe('Search tops the cache up (calendar-event-search)', () => {
  it('fetches 30 days back to a full year ahead, only on a device that keeps events and shows them', async () => {
    await ensureSearchEvents('2027-01-01')
    expect(calendarEvents).not.toHaveBeenCalled()
    await ensureEventsFor({ from: '2027-01-01', to: '2027-01-07' })
    calendarEvents.mockClear()
    await setShowEvents(false)
    await ensureSearchEvents('2027-01-01')
    expect(calendarEvents).not.toHaveBeenCalled()
    await setShowEvents(true)
    await ensureSearchEvents('2027-01-01')
    const asked = calendarEvents.mock.calls
    expect(asked[0][0]).toBe('2026-12-02')
    expect(asked.at(-1)![1]).toBe('2028-01-01')
    expect(covers(await cachedWindow(), { from: '2026-12-02', to: '2028-01-01' })).toBe(true)
  })

  it('moves its own window on to the next day, not a window the Calendar holds (PR 207 review)', async () => {
    await ensureEventsFor({ from: '2027-01-01', to: '2027-01-07' })
    await ensureSearchEvents('2027-01-01')
    expect(covers(await cachedWindow(), { from: '2026-12-02', to: '2028-01-01' })).toBe(true)
    // The next day, after the window went stale: Search's own window moves on.
    const stale = await cachedWindow()
    await db.meta.put({ key: 'calendar.events.window', value: { ...stale!, fetchedAt: 0 } })
    calendarEvents.mockClear()
    await ensureSearchEvents('2027-01-02')
    expect(calendarEvents).toHaveBeenCalled()
    expect(covers(await cachedWindow(), { from: '2026-12-03', to: '2028-01-02' })).toBe(true)
    // A window the Calendar set over a far stretch is left alone.
    await ensureEventsFor({ from: '2030-01-01', to: '2031-06-01' })
    calendarEvents.mockClear()
    await ensureSearchEvents('2027-01-02')
    expect(calendarEvents).not.toHaveBeenCalled()
  })

  it('moving its own window on keeps a day the Calendar still shows from it (PR 207 review)', async () => {
    await ensureEventsFor({ from: '2027-01-01', to: '2027-01-07' })
    await ensureSearchEvents('2027-01-01')
    // A Day opened from Search's window, still on screen the next day.
    const release = holdShownRange({ from: '2026-12-02', to: '2026-12-02' })
    await ensureSearchEvents('2027-01-02')
    // The shown day stays; the window's bound (MAX_WINDOW_DAYS) may leave the far end a day short.
    expect(covers(await cachedWindow(), { from: '2026-12-02', to: '2027-12-31' })).toBe(true)
    release()
  })

  it('after a held day cut its far end, Search still moves its window on once the day closes (PR 207 review)', async () => {
    await ensureEventsFor({ from: '2027-01-01', to: '2027-01-07' })
    await ensureSearchEvents('2027-01-01')
    const release = holdShownRange({ from: '2026-12-03', to: '2026-12-03' })
    await ensureSearchEvents('2027-01-03')
    // Capped: the held day kept, the far end short of 3 January 2028.
    expect(covers(await cachedWindow(), { from: '2026-12-03', to: '2028-01-02' })).toBe(true)
    release()
    calendarEvents.mockClear()
    await ensureSearchEvents('2027-01-04')
    expect(calendarEvents).toHaveBeenCalled()
    expect(covers(await cachedWindow(), { from: '2026-12-05', to: '2028-01-04' })).toBe(true)
  })

  it('a held day the bound would cut keeps the window as it is (PR 207 review)', async () => {
    await ensureEventsFor({ from: '2027-01-01', to: '2027-01-07' })
    await ensureSearchEvents('2027-01-02')
    const before = await cachedWindow()
    // Logical today moves back a day; the window's last day is on screen.
    const release = holdShownRange({ from: before!.to, to: before!.to })
    await ensureSearchEvents('2027-01-01')
    expect(covers(await cachedWindow(), { from: before!.to, to: before!.to })).toBe(true)
    release()
  })

  it('a covered range waits for a refresh on its way, and asks again if it went missing (PR 207 review)', async () => {
    await ensureEventsFor({ from: '2027-01-01', to: '2027-01-07' })
    await ensureSearchEvents('2027-01-01')
    const held = await cachedWindow()
    const day = { from: held!.from, to: held!.from }
    // Search moves on first; the Calendar then holds and asks for the old first day.
    calendarEvents.mockClear()
    let land = () => {}
    const gate = new Promise<void>((resolve) => { land = resolve })
    const plain = calendarEvents.getMockImplementation()!
    calendarEvents.mockImplementationOnce(async (from, to) => { await gate; return plain(from, to) })
    const search = ensureSearchEvents('2027-01-02')
    await vi.waitFor(() => expect(calendarEvents).toHaveBeenCalled())
    const release = holdShownRange(day)
    const calendar = ensureEventsFor(day)
    land()
    await Promise.all([search, calendar])
    expect(covers(await cachedWindow(), day)).toBe(true)
    release()
  })

  it('a Calendar refresh landing while Search reads its window is not replaced (PR 207 review)', async () => {
    await ensureEventsFor({ from: '2027-01-01', to: '2027-01-07' })
    await ensureSearchEvents('2027-01-01')
    let land = () => {}
    const gate = new Promise<void>((resolve) => { land = resolve })
    let reading = () => {}
    const read = new Promise<void>((resolve) => { reading = resolve })
    let once = true
    const real = db.meta.get.bind(db.meta)
    const spy = vi.spyOn(db.meta, 'get').mockImplementation((async (key: string) => {
      if (key === 'calendar.events.searchWindow' && once) { once = false; reading(); await gate }
      return real(key)
    }) as typeof db.meta.get)
    const search = ensureSearchEvents('2027-01-02')
    await read
    const far = { from: '2029-06-01', to: '2029-06-01' }
    const release = holdShownRange(far)
    await ensureEventsFor(far)
    land()
    await search
    spy.mockRestore()
    expect(covers(await cachedWindow(), far)).toBe(true)
    release()
  })

  it('the Calendar checks again after joining Search’s refresh, and fetches its own day', async () => {
    const week = { from: '2027-01-01', to: '2027-01-07' }
    await ensureEventsFor(week)
    calendarEvents.mockClear()
    let land = () => {}
    const held = new Promise<void>((resolve) => { land = resolve })
    const plain = calendarEvents.getMockImplementation()!
    calendarEvents.mockImplementationOnce(async (from, to) => { await held; return plain(from, to) })
    const search = ensureSearchEvents('2027-01-01')
    await new Promise((resolve) => setTimeout(resolve, 0))
    // A Day outside Search's window, opened while Search still refreshes.
    const far = { from: '2029-06-01', to: '2029-06-01' }
    const calendar = ensureEventsFor(far)
    land()
    await search
    await calendar
    expect(covers(await cachedWindow(), far)).toBe(true)
  })

  it('Search joining the Calendar’s refresh of a distant day leaves that day in place', async () => {
    await ensureEventsFor({ from: '2027-01-01', to: '2027-01-07' })
    calendarEvents.mockClear()
    let land = () => {}
    const held = new Promise<void>((resolve) => { land = resolve })
    const plain = calendarEvents.getMockImplementation()!
    calendarEvents.mockImplementationOnce(async (from, to) => { await held; return plain(from, to) })
    const far = { from: '2029-06-01', to: '2029-06-01' }
    const calendar = refreshEvents(far)
    const search = ensureSearchEvents('2027-01-01')
    await new Promise((resolve) => setTimeout(resolve, 0))
    land()
    await calendar
    await search
    expect(covers(await cachedWindow(), far)).toBe(true)
  })

  it('checks again after joining a narrower refresh already on its way', async () => {
    const week = { from: '2027-01-01', to: '2027-01-07' }
    await ensureEventsFor(week)
    calendarEvents.mockClear()
    // The narrower refresh's first request waits until Search has joined it.
    let land = () => {}
    const held = new Promise<void>((resolve) => { land = resolve })
    const plain = calendarEvents.getMockImplementation()!
    calendarEvents.mockImplementationOnce(async (from, to) => { await held; return plain(from, to) })
    const narrower = refreshEvents(week)
    const search = ensureSearchEvents('2027-01-01')
    await new Promise((resolve) => setTimeout(resolve, 0))
    land()
    await narrower
    await search
    expect(covers(await cachedWindow(), { from: '2026-12-02', to: '2028-01-01' })).toBe(true)
  })
})
