// Events of subscribed calendars on this device (OpenSpec change calendar-feeds,
// design D8). Server data, never ops: fetched for a window around what a calendar
// view shows (Day, Week, Plan, Month and Year, calendar-events-all-views), kept in
// Dexie for offline use, refreshed when stale, on reconnect and when the server says
// the calendars changed. A window wider than one request is fetched in pieces.
import { api } from './api'
import { addDaysISO, daysBetweenISO, logicalToday } from './dates'
import { db, getMeta, setMeta } from './db'
import { resettable } from './moduleState'
import type { CalendarEvent, CalendarSubscription, EventCommand } from './types'

const WINDOW_KEY = 'calendar.events.window'
const SHOW_KEY = 'calendar.showEvents'
/** The window Search last fetched: Search may move it on as the days pass, not a range the Calendar holds. */
const SEARCH_KEY = 'calendar.events.searchWindow'
/** A cache older than this is refreshed when a view asks for it. */
export const STALE_MS = 10 * 60 * 1000
/** Days fetched either side of the asked range. */
export const PAD_DAYS = 28
/** The server's bound on one request. */
export const MAX_DAYS = 92
/** The widest window a device fetches: the server's whole window, 30 days back, today and a year ahead (Search reads it all). */
export const MAX_WINDOW_DAYS = 396

export interface EventsWindow {
  from: string
  to: string
  fetchedAt: number
}

export interface DayRange {
  from: string
  to: string
}

export function cachedWindow(): Promise<EventsWindow | null> {
  return getMeta<EventsWindow | null>(WINDOW_KEY, null)
}

/** True when the cached window holds every day of the range. */
export function covers(win: EventsWindow | null, range: DayRange): boolean {
  return !!win && win.from <= range.from && win.to >= range.to
}

/**
 * The range to fetch: the asked range padded, within the server's bound; a range wider
 * than one request (stacked months, a year) is fetched as it is, up to MAX_WINDOW_DAYS.
 */
export function fetchRange(range: DayRange): DayRange {
  if (daysBetweenISO(range.from, range.to) + 1 > MAX_DAYS) {
    const last = addDaysISO(range.from, MAX_WINDOW_DAYS - 1)
    return { from: range.from, to: range.to < last ? range.to : last }
  }
  let from = addDaysISO(range.from, -PAD_DAYS)
  let to = addDaysISO(range.to, PAD_DAYS)
  if (daysBetweenISO(from, to) + 1 > MAX_DAYS) {
    const extra = Math.max(0, MAX_DAYS - (daysBetweenISO(range.from, range.to) + 1))
    from = addDaysISO(range.from, -Math.floor(extra / 2))
    to = addDaysISO(range.to, Math.ceil(extra / 2))
    if (daysBetweenISO(from, to) + 1 > MAX_DAYS) to = addDaysISO(from, MAX_DAYS - 1)
  }
  return { from, to }
}

/** A window as the requests that fetch it, each at most MAX_DAYS wide. */
export function requestRanges(win: DayRange): DayRange[] {
  const out: DayRange[] = []
  for (let from = win.from; from <= win.to; from = addDaysISO(from, MAX_DAYS)) {
    const last = addDaysISO(from, MAX_DAYS - 1)
    out.push({ from, to: last < win.to ? last : win.to })
  }
  return out
}

/**
 * The events route answers 404 feeds_disabled while both calendar feeds and calendar sync are
 * off (the default), so it is not asked then; the switches are plain 200 reads. When they
 * cannot be read the state is unknown and the events request is made anyway.
 */
async function calendarsOn(): Promise<boolean> {
  try {
    return (await api.calendarFeedsSwitch.get()).enabled || (await api.calendarSyncSwitch.get()).enabled
  } catch {
    return true // unknown: ask the events route, which fails by itself when offline
  }
}

let inflight: Promise<boolean> | null = null

/** The ranges calendar views have on screen: Search's window grows to keep them when it moves on. */
const shown = new Set<DayRange>()
resettable('calendarFeeds.shown', () => shown.clear())

/** `want` widened to the shown ranges that lie in `win`, the window it replaces. */
function keepShown(want: DayRange, win: EventsWindow): DayRange {
  const out = { ...want }
  for (const r of shown) {
    if (!covers(win, r)) continue
    if (r.from < out.from) out.from = r.from
    if (r.to > out.to) out.to = r.to
  }
  return out
}

/** A calendar view holds its range while mounted; the returned function lets it go. */
export function holdShownRange(range: DayRange): () => void {
  shown.add(range)
  return () => { shown.delete(range) }
}

/**
 * Fetch events for a range (padded) and replace the cache. Without a range, the
 * cached window is refreshed. Failures (offline, an older server) keep the cache and
 * resolve false. While calendars are off nothing is asked, the cache is emptied (no window
 * is kept, so turning them on is picked up by the next call) and it resolves false.
 */
export async function refreshEvents(range?: DayRange, still?: (win: EventsWindow | null) => boolean): Promise<boolean> {
  if (inflight) return inflight
  inflight = (async () => {
    try {
      const win = await cachedWindow()
      // Checked under the lock: the window the caller decided from may have been replaced since.
      if (still && !still(win)) return false
      const target = range ? fetchRange(range) : win ? { from: win.from, to: win.to } : null
      if (!target) return false
      // Nothing is asked while calendars are off: the cache is emptied and no window kept, so
      // turning them on is picked up by the next call.
      if (!(await calendarsOn())) {
        await db.transaction('rw', [db.calendarEvents, db.calendarSubscriptions, db.meta], async () => {
          await db.calendarEvents.clear()
          await db.calendarSubscriptions.clear()
          await db.meta.delete(WINDOW_KEY)
        })
        return false
      }
      // One request per piece, in order; an event in two pieces is kept once (by id).
      const events = new Map<string, CalendarEvent>()
      const subs = new Map<string, CalendarSubscription>()
      for (const piece of requestRanges(target)) {
        const res = await api.calendarEvents(piece.from, piece.to)
        for (const ev of res.events) events.set(ev.id, ev)
        for (const sub of res.subscriptions) subs.set(sub.id, sub)
      }
      let queued = 0
      await db.transaction('rw', [db.calendarEvents, db.calendarSubscriptions, db.meta, db.eventOutbox], async () => {
        const commands = await db.eventOutbox.toArray()
        const { landed, follow } = applyQueued(events, commands)
        if (landed.length) await db.eventOutbox.bulkDelete(landed)
        if (follow.length) await db.eventOutbox.bulkPut(follow)
        queued = commands.length - landed.length + follow.length
        await db.calendarEvents.clear()
        await db.calendarSubscriptions.clear()
        await db.calendarEvents.bulkPut([...events.values()])
        await db.calendarSubscriptions.bulkPut([...subs.values()])
        await setMeta(WINDOW_KEY, { from: target.from, to: target.to, fetchedAt: Date.now() } satisfies EventsWindow)
      })
      // Queued edits go out after a refresh; the outbox code loads only when there is one.
      if (queued) void import('./calendarEventEdits').then((m) => m.flushEventEdits())
      return true
    } catch {
      return false
    } finally {
      inflight = null
    }
  })()
  return inflight
}

/**
 * Draws the user's queued edits over fetched events (calendar-event-edits D6), so a refresh in
 * the middle of an offline edit does not undo it: a queued delete hides the event. A queued
 * create (calendar-event-create D5) is drawn again until the calendar holds its UID. Then it
 * landed: its key is returned for the caller to drop, and a change or delete made after it was
 * sent becomes a follow-up command against the calendar's id, returned for the caller to put
 * (final review I1). A create in flight is never redrawn; its answer does that.
 */
export function applyQueued(events: Map<string, CalendarEvent>, commands: readonly EventCommand[]): { landed: string[]; follow: EventCommand[] } {
  const landed: string[] = []
  const follow: EventCommand[] = []
  for (const c of commands) {
    if (c.create) {
      if (c.sending) continue
      const uid = c.create.uid
      const del = 'delete' in c.patch
      const arrived = [...events.values()].find((e) => e.subscriptionId === c.base.subscriptionId && e.uid === uid)
      if (!arrived) {
        if (!del) events.set(c.eventId, { ...c.base, ...c.next })
        continue
      }
      landed.push(c.key)
      if (!del && !c.next) continue
      const patch = del ? { delete: true as const } : c.next!
      follow.push({ key: `${c.connectionId}:${arrived.id}`, connectionId: c.connectionId, eventId: arrived.id, rev: arrived.rev ?? '', base: arrived, patch, notBefore: del ? c.notBefore : Date.now() })
      if (del) events.delete(arrived.id)
      else events.set(arrived.id, { ...arrived, ...c.next })
      continue
    }
    const ev = events.get(c.eventId)
    if (!ev) continue
    if ('delete' in c.patch) events.delete(c.eventId)
    else events.set(c.eventId, { ...ev, ...c.patch, ...c.next })
  }
  return { landed, follow }
}

/**
 * After the user changed their subscriptions (Settings): refresh the cached window, or
 * today when the device has none yet, so Today learns about a first calendar (today-agenda D3).
 */
export async function refreshAfterChange(): Promise<boolean> {
  const today = logicalToday()
  return refreshEvents((await cachedWindow()) ? undefined : { from: today, to: today })
}

/** Make sure the cache holds a fresh copy of the range (the calendar views call this on navigation). */
export async function ensureEventsFor(range: DayRange, now = Date.now()): Promise<void> {
  const win = await cachedWindow()
  if (covers(win, range) && now - win!.fetchedAt < STALE_MS) {
    // Covered now, but a refresh on its way (Search's, asked before this range was held)
    // may replace the window without it: wait for it and ask again if the range went missing.
    if (!inflight) return
    await inflight.catch(() => undefined)
    if (!covers(await cachedWindow(), range)) await refreshEvents(range)
    return
  }
  // A refresh already on its way (Search's, or another screen's) is joined: once it lands,
  // the window is checked again and this range asked for if that refresh did not cover it.
  const joined = inflight !== null
  await refreshEvents(range)
  if (joined && !covers(await cachedWindow(), range)) await refreshEvents(range)
}

/** How the cached events relate to what is on screen, for the toolbar's status text. */
export function eventsStatus(win: EventsWindow | null, range: DayRange, now = Date.now()): 'fresh' | 'stale' | 'missing' {
  if (!covers(win, range)) return 'missing'
  return now - win!.fetchedAt < STALE_MS ? 'fresh' : 'stale'
}

/** The "Calendars" toggle (per device, on by default). */
export function showEvents(): Promise<boolean> {
  return getMeta<boolean>(SHOW_KEY, true)
}

export function setShowEvents(on: boolean): Promise<void> {
  return setMeta(SHOW_KEY, on)
}

/**
 * Search's range (calendar-event-search): 30 days back and a year ahead, the
 * server's own window. Fetched only when the device already keeps events and the cache lies inside it, so a stretch the Calendar
 * is showing elsewhere is never replaced while Search is open.
 */
export async function ensureSearchEvents(today: string, back = 30, ahead = 365): Promise<void> {
  // The device's own switch, read here: the palette's first render assumes it on.
  if (!(await showEvents())) return
  const want = { from: addDaysISO(today, -back), to: addDaysISO(today, ahead) }
  // A refresh already on its way is joined: it may be the Calendar's narrower one, so the
  // window is checked again once it lands, and Search's range asked for if still missing.
  for (let pass = 0; pass < 2; pass++) {
    const win = await cachedWindow()
    const mine = await getMeta<DayRange | null>(SEARCH_KEY, null)
    const ours = !!win && !!mine && mine.from === win.from && mine.to === win.to
    // Nothing is asked on a device that never fetched events (calendars off or never opened),
    // nor over a range the Calendar holds beyond Search's; Search's own window moves on with the date.
    if (!win || (!ours && !covers(win, want) && (win.from < want.from || win.to > want.to))) return
    // Moving its own window on, Search keeps a day a calendar view still shows from it.
    // What one refresh can hold: the bound (MAX_WINDOW_DAYS) may cut the far end.
    const target = fetchRange(ours ? keepShown(want, win) : want)
    // A held day the bound would cut: the window stays as it is until that day closes.
    if (ours && [...shown].some(r => covers(win, r) && !(target.from <= r.from && target.to >= r.to))) return
    if (covers(win, target) && (pass > 0 || Date.now() - win.fetchedAt < STALE_MS)) return
    // refreshEvents, not ensureEventsFor: its own retry would skip the guard above.
    // Only over the window decided from: a Calendar refresh landing meanwhile (during the reads
    // above) holds a day Search must not replace, so the loop looks again.
    const same = (now: EventsWindow | null) => !!now && now.from === win.from && now.to === win.to && now.fetchedAt === win.fetchedAt
    await refreshEvents(target, same)
    // The window that landed is Search's, with its actual bounds, so it can move on next time.
    const got = await cachedWindow()
    if (got && covers(got, target)) await setMeta(SEARCH_KEY, { from: got.from, to: got.to } satisfies DayRange)
  }
}
