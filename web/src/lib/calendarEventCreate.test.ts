import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { FakeApiError, createCalendarEvent, updateCalendarEvent, deleteCalendarEvent, calendarEvents } = vi.hoisted(() => {
  class FakeApiError extends Error {
    serverMessage: string
    constructor(public status: number, public code: string, message: string) {
      super(message)
      this.serverMessage = message
    }
  }
  return { FakeApiError, createCalendarEvent: vi.fn(), updateCalendarEvent: vi.fn(), deleteCalendarEvent: vi.fn(), calendarEvents: vi.fn() }
})
vi.mock('./api', () => ({
  ApiError: FakeApiError,
  isNetworkError: (e: unknown) => e instanceof TypeError,
  api: {
    createCalendarEvent: (...a: unknown[]) => createCalendarEvent(...a),
    updateCalendarEvent: (...a: unknown[]) => updateCalendarEvent(...a),
    deleteCalendarEvent: (...a: unknown[]) => deleteCalendarEvent(...a),
    calendarEvents: (...a: unknown[]) => calendarEvents(...a),
    calendarFeedsSwitch: { get: async () => ({ enabled: false }) },
    calendarSyncSwitch: { get: async () => ({ enabled: true }) },
  },
}))

import { commandKey, createEvent, createEventUndoable, creatableCalendars, discardEventEdit, editEvent, flushEventEdits, onEventNotice, retryEventEdit } from './calendarEventEdits'
import { applyQueued, refreshEvents } from './calendarFeeds'
import { db, setMeta, useDatabase } from './db'
import type { CalendarEvent, CalendarSubscription } from './types'

const UID = '6f1c2e3a-9b4d-4c1e-8f2a-0123456789ab'
const sub: CalendarSubscription = { id: 's1', name: 'Work', color: '', enabled: true, lastSuccessAt: 1, managed: true, connectionId: 'c1', calendarUrl: 'https://x/cal/', editEvents: true, caps: { create: true, update: true, delete: true } }
const input = { summary: 'Dentist', start: { date: '2026-11-12', time: '14:00', tz: 'Europe/London' }, end: { date: '2026-11-12', time: '15:00', tz: 'Europe/London' }, allDay: false }
const served = (extra: Partial<CalendarEvent> = {}): CalendarEvent => ({ id: 'srv1', subscriptionId: 's1', uid: UID, summary: 'Dentist', location: '', allDay: false, free: false, rev: 'r1', start: input.start, end: input.end, access: { update: true, delete: true }, ...extra })
const notices: string[] = []
let online = false

let n = 0
beforeEach(async () => {
  useDatabase(`event-create-${Date.now()}-${n++}`)
  vi.clearAllMocks()
  notices.length = 0
  onEventNotice((t) => notices.push(t))
  online = false
  vi.stubGlobal('navigator', { get onLine() { return online } })
  await db.calendarSubscriptions.put(sub)
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('creating events (calendar-event-create D5)', () => {
  it('creatableCalendars keeps only shown calendars with edits on and caps.create', () => {
    const subs: CalendarSubscription[] = [
      sub,
      { ...sub, id: 'ro', caps: { create: false, update: true, delete: true } },
      { ...sub, id: 'off', editEvents: false },
      { ...sub, id: 'hidden', enabled: false },
      { ...sub, id: 'ics', managed: false, connectionId: undefined, calendarUrl: undefined, caps: undefined },
    ]
    expect(creatableCalendars(subs).map((s) => s.id)).toEqual(['s1'])
  })

  it('an offline create shows a pending row at once and sends it when back online, swapping the row', async () => {
    const row = await createEvent(sub, input, UID)
    expect(row.id).toBe(`pending:${UID}`)
    expect(await db.calendarEvents.get(row.id)).toMatchObject({ summary: 'Dentist', uid: UID, subscriptionId: 's1' })
    expect((await db.eventOutbox.get(commandKey('c1', row.id)))!.create).toEqual({ calendarUrl: 'https://x/cal/', uid: UID, ...input })
    expect(createCalendarEvent).not.toHaveBeenCalled()
    online = true
    createCalendarEvent.mockResolvedValue({ event: served() })
    await flushEventEdits()
    expect(createCalendarEvent).toHaveBeenCalledTimes(1)
    expect(createCalendarEvent).toHaveBeenCalledWith('c1', { calendarUrl: 'https://x/cal/', uid: UID, ...input })
    expect(await db.calendarEvents.get(row.id)).toBeUndefined()
    expect((await db.calendarEvents.get('srv1'))!.rev).toBe('r1')
    expect(await db.eventOutbox.count()).toBe(0)
  })

  it('a refused create removes the pending row and says why', async () => {
    online = true
    createCalendarEvent.mockRejectedValue(new FakeApiError(403, 'calendar_read_only', 'this calendar is read-only'))
    calendarEvents.mockResolvedValue({ events: [], subscriptions: [sub] })
    const row = await createEvent(sub, input, UID)
    await flushEventEdits()
    expect(await db.calendarEvents.get(row.id)).toBeUndefined()
    expect(await db.eventOutbox.count()).toBe(0)
    expect(notices).toEqual(['This calendar did not accept the event'])
  })

  it('a failure while online keeps the create with Retry, and Discard removes the pending row', async () => {
    online = true
    createCalendarEvent.mockRejectedValue(new FakeApiError(502, 'calendar_unreachable', 'the calendar could not be reached'))
    const row = await createEvent(sub, input, UID)
    await flushEventEdits()
    const key = commandKey('c1', row.id)
    expect((await db.eventOutbox.get(key))!.failed).toBe('calendar_unreachable')
    expect(await db.calendarEvents.get(row.id)).toBeDefined()
    await discardEventEdit(key)
    expect(await db.calendarEvents.get(row.id)).toBeUndefined()
    expect(await db.eventOutbox.count()).toBe(0)
  })

  it('a lost answer while online keeps the create, and Retry sends the same UID again', async () => {
    online = true
    createCalendarEvent.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const row = await createEvent(sub, input, UID)
    await flushEventEdits()
    const key = commandKey('c1', row.id)
    expect((await db.eventOutbox.get(key))!.failed).toBe('unreachable')
    createCalendarEvent.mockResolvedValue({ event: served() })
    await retryEventEdit(key)
    expect(createCalendarEvent).toHaveBeenCalledTimes(2)
    expect(createCalendarEvent.mock.calls[1]).toEqual(createCalendarEvent.mock.calls[0])
    expect(createCalendarEvent.mock.calls[1][1]).toMatchObject({ uid: UID })
    expect(await db.eventOutbox.count()).toBe(0)
  })
})

const at = (time: string, end: string) => ({ start: { date: '2026-11-12', time, tz: 'Europe/London' }, end: { date: '2026-11-12', time: end, tz: 'Europe/London' }, allDay: false })

describe('pending events (calendar-event-create D5)', () => {
  it('an edit before it is sent merges into the create', async () => {
    const row = await createEvent(sub, input, UID)
    await editEvent(row, at('16:00', '17:00'))
    await editEvent(row, { summary: 'Dentist (moved)' })
    const cmds = await db.eventOutbox.toArray()
    expect(cmds).toHaveLength(1)
    expect(cmds[0].create).toMatchObject({ uid: UID, summary: 'Dentist (moved)', ...at('16:00', '17:00') })
    expect((await db.calendarEvents.get(row.id))!.start.time).toBe('16:00')
    online = true
    createCalendarEvent.mockResolvedValue({ event: served() })
    await flushEventEdits()
    expect(createCalendarEvent).toHaveBeenCalledWith('c1', expect.objectContaining({ summary: 'Dentist (moved)', start: at('16:00', '17:00').start }))
    expect(updateCalendarEvent).not.toHaveBeenCalled()
  })

  it('a delete before it is sent cancels the create without a request', async () => {
    const row = await createEvent(sub, input, UID)
    await editEvent(row, { delete: true })
    expect(await db.calendarEvents.get(row.id)).toBeUndefined()
    expect(await db.eventOutbox.count()).toBe(0)
    online = true
    await flushEventEdits()
    expect(createCalendarEvent).not.toHaveBeenCalled()
  })

  it('a change made while the create is in flight goes out against the new id', async () => {
    online = true
    let answer!: (v: unknown) => void
    createCalendarEvent.mockReturnValue(new Promise((r) => { answer = r }))
    updateCalendarEvent.mockResolvedValue({ event: served({ id: 'srv2', rev: 'r2', summary: 'Later' }), replaces: 'srv1' })
    const row = await createEvent(sub, input, UID)
    await vi.waitFor(() => expect(createCalendarEvent).toHaveBeenCalled())
    await editEvent(row, { summary: 'Later' })
    answer({ event: served() })
    await vi.waitFor(() => expect(updateCalendarEvent).toHaveBeenCalledWith('c1', 'srv1', { summary: 'Later', rev: 'r1' }))
    await vi.waitFor(async () => expect((await db.calendarEvents.get('srv2'))?.summary).toBe('Later'))
  })

  it('Undo before it is sent cancels it; after, it deletes the created event', async () => {
    const undoEarly = await createEventUndoable(sub, input)
    await undoEarly()
    expect(await db.calendarEvents.count()).toBe(0)
    expect(await db.eventOutbox.count()).toBe(0)
    online = true
    createCalendarEvent.mockImplementation(async (_c: string, body: { uid: string }) => ({ event: served({ uid: body.uid }) }))
    deleteCalendarEvent.mockResolvedValue(undefined)
    const undo = await createEventUndoable(sub, input)
    await vi.waitFor(async () => expect(await db.calendarEvents.get('srv1')).toBeDefined())
    await undo()
    await vi.waitFor(() => expect(deleteCalendarEvent).toHaveBeenCalledWith('c1', 'srv1', 'r1'))
    expect(await db.calendarEvents.get('srv1')).toBeUndefined()
  })

  it('applyQueued re-adds a pending create, and reports one the fetched events already hold', async () => {
    const row = await createEvent(sub, input, UID)
    const commands = await db.eventOutbox.toArray()
    const fresh = new Map<string, CalendarEvent>()
    expect(applyQueued(fresh, commands)).toEqual([])
    expect(fresh.get(row.id)).toMatchObject({ uid: UID })
    const landed = new Map([['srv1', served()]])
    expect(applyQueued(landed, commands)).toEqual([commandKey('c1', row.id)])
    expect(landed.has(row.id)).toBe(false)
  })

  it('a refresh keeps a queued create, and drops it once the calendar holds its UID', async () => {
    await setMeta('calendar.events.window', { from: '2026-11-01', to: '2026-11-30', fetchedAt: 1 })
    const row = await createEvent(sub, input, UID)
    calendarEvents.mockResolvedValue({ events: [], subscriptions: [sub] })
    expect(await refreshEvents()).toBe(true)
    expect(await db.calendarEvents.get(row.id)).toBeDefined()
    calendarEvents.mockResolvedValue({ events: [served()], subscriptions: [sub] })
    expect(await refreshEvents()).toBe(true)
    expect(await db.calendarEvents.get(row.id)).toBeUndefined()
    expect(await db.calendarEvents.get('srv1')).toBeDefined()
    expect(await db.eventOutbox.count()).toBe(0)
  })
})
