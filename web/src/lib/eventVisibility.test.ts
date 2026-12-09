// Calendar events hidden from Today, Upcoming and the calendar (fork: hide-events): reading
// the stored hide-list, what it hides, how occurrences lapse 7 days after their date, and
// the pruned, capped value a write stores.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from './db'
import {
  eventLastDate, eventsHiddenValue, hiddenEventsNeedTidy, isEventHidden, isRepeating, readEventsHidden, setEventHidden, tidyHiddenEvents,
  HIDDEN_EVENT_KEEP_DAYS, MAX_HIDDEN_OCCURRENCES, MAX_HIDDEN_SERIES, type HiddenEvents,
} from './eventVisibility'
import { resetDeviceId } from './ops'
import type { CalendarEvent } from './types'
import { USER_PREFS_ID } from './userPrefs'

let n = 0
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  useDatabase(`event-visibility-${Date.now()}-${n++}`)
  resetDeviceId()
})
afterEach(() => { vi.unstubAllGlobals() })

function ev(id: string, date: string, extra: Partial<CalendarEvent> = {}): CalendarEvent {
  return { id, subscriptionId: 'work', uid: `uid-${id}`, summary: id, location: '', start: { date, time: '10:00' }, end: { date, time: '10:30' }, allDay: false, free: false, ...extra }
}

const NONE: HiddenEvents = { occurrences: {}, series: [] }

describe('readEventsHidden', () => {
  it('reads occurrences with their date and series as calendar and uid, and nothing malformed', () => {
    const v = JSON.stringify({ o: { a: '2026-12-08', b: 3, c: 'not a date' }, s: [['work', 'uid-x'], ['work'], 'x'] })
    expect(readEventsHidden({ events_hidden: v })).toEqual({ occurrences: { a: '2026-12-08' }, series: [['work', 'uid-x']] })
    for (const bad of ['', 'not json', '[]', 'null', '"a"']) expect(readEventsHidden({ events_hidden: bad })).toEqual(NONE)
    expect(readEventsHidden(null)).toEqual(NONE)
  })
})

describe('eventLastDate', () => {
  it('is the last day the event shows: an all-day end is exclusive', () => {
    expect(eventLastDate(ev('a', '2026-12-08'))).toBe('2026-12-08')
    expect(eventLastDate(ev('b', '2026-12-07', { allDay: true, start: { date: '2026-12-07' }, end: { date: '2027-01-04' } }))).toBe('2027-01-03')
    expect(eventLastDate(ev('c', '2026-12-08', { end: { date: '2026-12-09', time: '01:00' } }))).toBe('2026-12-09')
  })
})

describe('isEventHidden', () => {
  const hidden: HiddenEvents = { occurrences: { one: '2026-12-08' }, series: [['work', 'uid-standup']] }

  it('hides one occurrence, or every occurrence of a hidden series, and nothing else', () => {
    expect(isEventHidden(ev('one', '2026-12-08'), hidden, '2026-12-08')).toBe(true)
    expect(isEventHidden(ev('two', '2026-12-08'), hidden, '2026-12-08')).toBe(false)
    expect(isEventHidden(ev('s1', '2026-12-09', { uid: 'uid-standup' }), hidden, '2026-12-08')).toBe(true)
    expect(isEventHidden(ev('s2', '2027-03-01', { uid: 'uid-standup' }), hidden, '2026-12-08')).toBe(true)
    // The same uid in another calendar is another series.
    expect(isEventHidden(ev('s3', '2026-12-09', { uid: 'uid-standup', subscriptionId: 'home' }), hidden, '2026-12-08')).toBe(false)
  })

  it(`keeps an occurrence hidden for ${HIDDEN_EVENT_KEEP_DAYS} days after its date, then lets it show`, () => {
    expect(isEventHidden(ev('one', '2026-12-08'), hidden, '2026-12-15')).toBe(true)
    expect(isEventHidden(ev('one', '2026-12-08'), hidden, '2026-12-16')).toBe(false)
  })
})

describe('isRepeating', () => {
  it('is true when another cached occurrence shares the calendar and uid', () => {
    const a = ev('a', '2026-12-08', { uid: 'u' })
    const b = ev('b', '2026-12-09', { uid: 'u' })
    const c = ev('c', '2026-12-09', { uid: 'u', subscriptionId: 'home' })
    expect(isRepeating(a, [a, b])).toBe(true)
    expect(isRepeating(a, [a, c])).toBe(false)
    expect(isRepeating(a, [a])).toBe(false)
  })
})

describe('eventsHiddenValue', () => {
  it('drops lapsed occurrences and anything of a deleted calendar, and stores "" for nothing', () => {
    const h: HiddenEvents = { occurrences: { old: '2026-11-30', recent: '2026-12-02', next: '2026-12-20' }, series: [['work', 'u1'], ['gone', 'u2']] }
    const v = JSON.parse(eventsHiddenValue(h, '2026-12-09', ['work']))
    expect(v).toEqual({ o: { next: '2026-12-20', recent: '2026-12-02' }, s: [['work', 'u1']] })
    expect(eventsHiddenValue(NONE, '2026-12-09', ['work'])).toBe('')
    // Without the calendars known, none is pruned as deleted.
    expect(JSON.parse(eventsHiddenValue(h, '2026-12-09', [])).s).toEqual([['work', 'u1'], ['gone', 'u2']])
  })

  it('caps occurrences, keeping the latest dates, and series, keeping the newest hides', () => {
    const occurrences: Record<string, string> = {}
    for (let i = 0; i < MAX_HIDDEN_OCCURRENCES + 5; i++) occurrences[`e${i}`] = `2027-${String(1 + Math.floor(i / 28) % 12).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`
    const series: [string, string][] = Array.from({ length: MAX_HIDDEN_SERIES + 3 }, (_, i) => ['work', `u${i}`])
    const v = JSON.parse(eventsHiddenValue({ occurrences, series }, '2026-12-09', []))
    expect(Object.keys(v.o)).toHaveLength(MAX_HIDDEN_OCCURRENCES)
    expect(v.s).toHaveLength(MAX_HIDDEN_SERIES)
    expect(v.s.at(-1)).toEqual(['work', `u${MAX_HIDDEN_SERIES + 2}`])
    expect(v.s[0]).toEqual(['work', 'u3'])
  })
})

describe('hiddenEventsNeedTidy', () => {
  it('is true only when an occurrence has lapsed', () => {
    expect(hiddenEventsNeedTidy({ occurrences: { a: '2026-12-08' }, series: [] }, '2026-12-15')).toBe(false)
    expect(hiddenEventsNeedTidy({ occurrences: { a: '2026-12-08' }, series: [] }, '2026-12-16')).toBe(true)
    expect(hiddenEventsNeedTidy(NONE, '2026-12-16')).toBe(false)
  })
})

describe('setEventHidden', () => {
  it('hides one occurrence or a series, and shows them again, in one write each', async () => {
    const standup = ev('s1', '2026-12-08', { uid: 'uid-standup' })
    const at = { today: '2026-12-08', calendars: ['work'] }
    await setEventHidden(null, at, standup, 'one', true)
    let row = await db.userPrefs.get(USER_PREFS_ID)
    expect(readEventsHidden(row)).toEqual({ occurrences: { s1: '2026-12-08' }, series: [] })
    await setEventHidden(row, at, standup, 'series', true)
    row = await db.userPrefs.get(USER_PREFS_ID)
    expect(readEventsHidden(row).series).toEqual([['work', 'uid-standup']])
    await setEventHidden(row, at, standup, 'series', false)
    row = await db.userPrefs.get(USER_PREFS_ID)
    // Showing the series leaves the occurrence hidden on its own.
    expect(readEventsHidden(row)).toEqual({ occurrences: { s1: '2026-12-08' }, series: [] })
    await setEventHidden(row, at, standup, 'one', false)
    expect((await db.userPrefs.get(USER_PREFS_ID))?.events_hidden).toBe('')
  })
})

describe('tidyHiddenEvents', () => {
  it('writes only when an occurrence has lapsed, and then drops it', async () => {
    const at = { today: '2026-12-08', calendars: ['work'] }
    await setEventHidden(null, at, ev('old', '2026-12-01'), 'one', true)
    await setEventHidden(await db.userPrefs.get(USER_PREFS_ID), at, ev('next', '2026-12-20'), 'one', true)
    const row = await db.userPrefs.get(USER_PREFS_ID)
    expect(await tidyHiddenEvents(row, { today: '2026-12-08', calendars: ['work'] })).toBe(false)
    expect(await tidyHiddenEvents(row, { today: '2026-12-09', calendars: ['work'] })).toBe(true)
    expect(readEventsHidden(await db.userPrefs.get(USER_PREFS_ID)).occurrences).toEqual({ next: '2026-12-20' })
  })
})
