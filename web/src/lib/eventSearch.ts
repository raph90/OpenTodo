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
