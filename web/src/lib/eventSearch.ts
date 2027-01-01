// Calendar events in Search (calendar-event-search): the events this device has cached,
// each series once, at its next occurrence from today or, when it has none left, its
// last. Built on the device from the local cache, never asked of the server.
import { formatDateHeading, formatTime, localDueOf } from './dates'
import { t } from './i18n'
import { seriesKey } from './hiddenEvents'
import { createStore } from './store'
import type { CalendarEvent } from './types'

/** The event Search opened: the first of its blocks to mount opens its details. */
export const revealedEvent = createStore<string | null>('revealedEvent', null)

/** An event's local day. */
export const eventDay = (ev: CalendarEvent, zone?: string): string => localDueOf({ date: ev.start.date, time: ev.start.time, tz: ev.start.tz }, zone).date

/** One occurrence per series, of the calendars shown, with a title to find it by. */
export function searchableEvents(events: readonly CalendarEvent[], hidden: ReadonlySet<string>, today: string, zone?: string): { ev: CalendarEvent; day: string }[] {
  const best = new Map<string, { ev: CalendarEvent; day: string }>()
  for (const ev of events) {
    if (!ev.summary.trim() || hidden.has(ev.subscriptionId)) continue
    const day = eventDay(ev, zone)
    const key = seriesKey(ev)
    const had = best.get(key)
    // The next one from today wins; with none ahead, the latest.
    const better = !had
      || (day >= today && (had.day < today || day < had.day || (day === had.day && (ev.start.time ?? '') < (had.ev.start.time ?? ''))))
      || (day < today && had.day < today && day > had.day)
    if (better) best.set(key, { ev, day })
  }
  return [...best.values()].sort((a, b) => (a.day >= today) === (b.day >= today) ? (a.day >= today ? a.day.localeCompare(b.day) : b.day.localeCompare(a.day)) : a.day >= today ? -1 : 1)
}

/** Search's second line for an event: its day and time, and its calendar. */
export function eventSecondary(ev: CalendarEvent, day: string, today: string, calendar?: string, zone?: string): string {
  const time = ev.allDay || !ev.start.time ? t('All day') : formatTime(localDueOf({ date: ev.start.date, time: ev.start.time, tz: ev.start.tz }, zone).time ?? ev.start.time)
  return [`${formatDateHeading(day, today)}, ${time}`, calendar].filter(Boolean).join(' · ')
}
