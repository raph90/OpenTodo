// Calendar events in Search (calendar-event-search): the events this device has cached,
// each series once, at its next occurrence from today or, when it has none left, its
// last. Built on the device from the local cache, never asked of the server.
import { formatDateHeading, formatTime, localDueOf } from './dates'
import { t } from './i18n'
import { seriesKey } from './hiddenEvents'
import { createStore } from './store'
import type { CalendarEvent } from './types'

/** The event Search opened and the day it opened the Day view on: the first of its blocks drawn there opens its details. */
export type EventReveal = { id: string; date: string }
export const revealedEvent = createStore<EventReveal | null>('revealedEvent', null)

/**
 * Whether a block of event `id` drawn on `day` (unknown for a row outside a day) may claim the
 * reveal: only on the Day view of the chosen day, so a block on the screen being left, or a
 * neighbouring day's block of a multi-day event, leaves it for the chosen day.
 */
export function claimsReveal(reveal: EventReveal | null, id: string, route: { view: string; date?: string }, today: string, day?: string): boolean {
  if (!reveal || reveal.id !== id || route.view !== 'day' || (route.date ?? today) !== reveal.date) return false
  return day === undefined || day === reveal.date
}

/** An occurrence's local day and time, as the viewer sees it ('' for an all-day one, which sorts first). */
const localStart = (ev: CalendarEvent, zone?: string) => {
  const at = localDueOf({ date: ev.start.date, time: ev.start.time, tz: ev.start.tz }, zone)
  return { day: at.date, key: `${at.date} ${ev.allDay ? '' : at.time ?? ''}` }
}

/** One occurrence per series of the events given (already filtered as the Calendar draws them), with a title to find it by. */
export function searchableEvents(events: readonly CalendarEvent[], today: string, zone?: string): { ev: CalendarEvent; day: string }[] {
  const best = new Map<string, { ev: CalendarEvent; day: string; key: string }>()
  for (const ev of events) {
    if (!ev.summary.trim()) continue
    const { day, key } = localStart(ev, zone)
    const had = best.get(seriesKey(ev))
    // The earliest from today wins; with none ahead, the latest, both by the viewer's local time.
    const better = !had
      || (day >= today && (had.day < today || key < had.key))
      || (day < today && had.day < today && key > had.key)
    if (better) best.set(seriesKey(ev), { ev, day, key })
  }
  const upcoming = [...best.values()].filter((x) => x.day >= today).sort((a, b) => a.key.localeCompare(b.key))
  const past = [...best.values()].filter((x) => x.day < today).sort((a, b) => b.key.localeCompare(a.key))
  return [...upcoming, ...past].map(({ ev, day }) => ({ ev, day }))
}

/** Search's second line for an event: its day and time, and its calendar. */
export function eventSecondary(ev: CalendarEvent, day: string, today: string, calendar?: string, zone?: string): string {
  const time = ev.allDay || !ev.start.time ? t('All day') : formatTime(localDueOf({ date: ev.start.date, time: ev.start.time, tz: ev.start.tz }, zone).time ?? ev.start.time)
  return [`${formatDateHeading(day, today)}, ${time}`, calendar].filter(Boolean).join(' · ')
}
