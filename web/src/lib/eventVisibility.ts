// Calendar events hidden from Today, Upcoming and the calendar (fork: hide-events).
// `user_prefs.events_hidden` holds, as JSON, the occurrences hidden one at a time with
// the last day each shows (`o`), and the series hidden whole as [calendar id, uid] (`s`).
// Written whole through one op, so it works offline and converges by last-writer-wins.
// An occurrence lapses HIDDEN_EVENT_KEEP_DAYS after its last day: from then on it is
// ignored, and the next write (or the daily tidy) drops it. A series stays until shown
// again or its calendar is deleted. The caps keep the value far below MaxValueBytes.
import { addDaysISO } from './dateParts'
import { mutate } from './ops'
import { USER_PREFS_ID } from './userPrefs'
import type { CalendarEvent, UserPrefs } from './types'

export const HIDDEN_EVENT_KEEP_DAYS = 7
export const MAX_HIDDEN_OCCURRENCES = 500
export const MAX_HIDDEN_SERIES = 200

export type HiddenSeries = readonly [calendarId: string, uid: string]
export interface HiddenEvents {
  /** Event id → the last day it shows. */
  occurrences: Readonly<Record<string, string>>
  /** Oldest hide first. */
  series: readonly HiddenSeries[]
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** The stored hide-list; anything malformed reads as nothing hidden. */
export function readEventsHidden(row: Partial<UserPrefs> | null | undefined): HiddenEvents {
  const none: HiddenEvents = { occurrences: {}, series: [] }
  const v = row?.events_hidden
  if (typeof v !== 'string' || !v) return none
  let parsed: unknown
  try {
    parsed = JSON.parse(v)
  } catch {
    return none
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return none
  const { o, s } = parsed as { o?: unknown; s?: unknown }
  const occurrences: Record<string, string> = {}
  if (o && typeof o === 'object' && !Array.isArray(o)) {
    for (const [id, date] of Object.entries(o)) if (typeof date === 'string' && DATE.test(date)) occurrences[id] = date
  }
  const series: HiddenSeries[] = Array.isArray(s)
    ? s.filter((x): x is [string, string] => Array.isArray(x) && x.length === 2 && typeof x[0] === 'string' && typeof x[1] === 'string')
    : []
  return { occurrences, series }
}

/** The last day an event shows: an all-day event's end date is exclusive. */
export function eventLastDate(e: Pick<CalendarEvent, 'start' | 'end' | 'allDay'>): string {
  const end = e.end?.date ?? e.start.date
  if (e.allDay) return end > e.start.date ? addDaysISO(end, -1) : e.start.date
  return end < e.start.date ? e.start.date : end
}

const lapsed = (lastDate: string, today: string) => addDaysISO(lastDate, HIDDEN_EVENT_KEEP_DAYS) < today
const sameSeries = (a: HiddenSeries, calendarId: string, uid: string) => a[0] === calendarId && a[1] === uid

/** Whether an event is hidden: its occurrence (until it lapses) or its whole series. */
export function isEventHidden(e: Pick<CalendarEvent, 'id' | 'subscriptionId' | 'uid'>, hidden: HiddenEvents, today: string): boolean {
  const date = hidden.occurrences[e.id]
  if (date && !lapsed(date, today)) return true
  return !!e.uid && hidden.series.some((s) => sameSeries(s, e.subscriptionId, e.uid))
}

/**
 * Whether the event repeats, as far as this device can tell: another cached occurrence
 * shares its calendar and uid. A rare repeat (monthly, yearly) with no other occurrence
 * cached reads as a single event.
 */
export function isRepeating(e: Pick<CalendarEvent, 'id' | 'subscriptionId' | 'uid'>, events: readonly Pick<CalendarEvent, 'id' | 'subscriptionId' | 'uid'>[]): boolean {
  return !!e.uid && events.some((x) => x.id !== e.id && x.subscriptionId === e.subscriptionId && x.uid === e.uid)
}

/** Whether any hidden occurrence has lapsed, so the daily tidy has something to drop. */
export function hiddenEventsNeedTidy(hidden: HiddenEvents, today: string): boolean {
  return Object.values(hidden.occurrences).some((d) => lapsed(d, today))
}

/**
 * The value to store: lapsed occurrences dropped, and, when `calendars` (the calendars
 * this device knows) is not empty, series of a deleted calendar too; then capped,
 * keeping the latest-dated occurrences and the newest series. Keys sorted, "" when
 * nothing is hidden.
 */
export function eventsHiddenValue(hidden: HiddenEvents, today: string, calendars: readonly string[]): string {
  const known = calendars.length ? new Set(calendars) : null
  const occ = Object.entries(hidden.occurrences)
    .filter(([, d]) => !lapsed(d, today))
    .sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : a[0] < b[0] ? -1 : 1))
    .slice(0, MAX_HIDDEN_OCCURRENCES)
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
  const series = hidden.series.filter((s) => !known || known.has(s[0])).slice(-MAX_HIDDEN_SERIES)
  if (!occ.length && !series.length) return ''
  return JSON.stringify({ o: Object.fromEntries(occ), s: series })
}

/** Hides or shows one occurrence or the event's whole series (one op), pruning as it writes. */
export async function setEventHidden(
  row: Partial<UserPrefs> | null | undefined,
  at: { today: string; calendars: readonly string[] },
  e: Pick<CalendarEvent, 'id' | 'subscriptionId' | 'uid' | 'start' | 'end' | 'allDay'>,
  scope: 'one' | 'series',
  hide: boolean,
): Promise<void> {
  const hidden = readEventsHidden(row)
  const occurrences = { ...hidden.occurrences }
  let series = hidden.series
  if (scope === 'one') {
    if (hide) occurrences[e.id] = eventLastDate(e)
    else delete occurrences[e.id]
  } else {
    series = series.filter((s) => !sameSeries(s, e.subscriptionId, e.uid))
    if (hide && e.uid) series = [...series, [e.subscriptionId, e.uid]]
  }
  return mutate('user_prefs', USER_PREFS_ID, { events_hidden: eventsHiddenValue({ occurrences, series }, at.today, at.calendars) })
}

/** The daily tidy: drops lapsed occurrences (one op), only when there are some. */
export async function tidyHiddenEvents(row: Partial<UserPrefs> | null | undefined, at: { today: string; calendars: readonly string[] }): Promise<boolean> {
  const hidden = readEventsHidden(row)
  if (!hiddenEventsNeedTidy(hidden, at.today)) return false
  await mutate('user_prefs', USER_PREFS_ID, { events_hidden: eventsHiddenValue(hidden, at.today, at.calendars) })
  return true
}
