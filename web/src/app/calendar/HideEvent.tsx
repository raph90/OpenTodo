// Hiding calendar events (fork: hide-events). An event's details popover offers "Hide this
// event" and, for a repeating event, "Hide every …"; each write offers Undo. The Calendars
// menu's "Hidden events" opens a dialog listing what is hidden, each with Show. The
// hide-list itself is lib/eventVisibility.ts; useVisibleCalendarEvents applies it.
import { useMemo } from 'react'
import { addDaysISO, formatShort, logicalToday } from '../../lib/dates'
import { isRepeating, readEventsHidden, setEventHidden, HIDDEN_EVENT_KEEP_DAYS } from '../../lib/eventVisibility'
import { t } from '../../lib/i18n'
import { useCalendarEvents, useCalendarSubscriptions, useVisibleCalendarEvents } from '../../lib/liveData'
import { currentUserPrefsRow, useUserPrefsRow } from '../../lib/localData'
import { mutate } from '../../lib/ops'
import { createStore } from '../../lib/store'
import type { CalendarEvent } from '../../lib/types'
import { USER_PREFS_ID } from '../../lib/userPrefs'
import { Button, Dialog, MenuItem } from '../../ui'
import { act } from '../actionError'
import { ACTION_TOAST_MS, showBulkToast } from '../bulk/toastStore'

const dialog = createStore<boolean>('hiddenEventsDialog', false)

/** Writes a hide (or show) and offers Undo, which puts the list back as it was. */
async function changeHidden(ev: CalendarEvent, scope: 'one' | 'series', hide: boolean, calendars: readonly string[], label: string): Promise<void> {
  const row = currentUserPrefsRow()
  const before = row?.events_hidden ?? ''
  await setEventHidden(row, { today: logicalToday(), calendars }, ev, scope, hide)
  showBulkToast(label, null, { ttl: ACTION_TOAST_MS, action: { label: t('Undo'), run: () => act(mutate('user_prefs', USER_PREFS_ID, { events_hidden: before })) } })
}

/** The popover's hide buttons: this event, and every one of a repeating event. */
export function HideEventActions({ ev, onDone }: { ev: CalendarEvent; onDone?: () => void }) {
  const { shown, subs } = useVisibleCalendarEvents()
  const repeating = useMemo(() => isRepeating(ev, shown), [ev, shown])
  const calendars = subs.map((s) => s.id)
  const title = ev.summary || t('Busy')
  const hide = (scope: 'one' | 'series') => {
    onDone?.()
    act(changeHidden(ev, scope, true, calendars, scope === 'one' ? t('{title} hidden on all devices', { title }) : t('Every “{title}” hidden on all devices', { title })))
  }
  return (
    // Flush with the popover's lines: the ghost padding sits outside them, and a long label wraps from the start (fork: hide-event-align).
    <div className="-mx-2.5 flex flex-col items-start gap-0.5 pt-1.5" data-event-hide>
      <Button size="sm" variant="ghost" icon="eye-off" className="justify-start text-start" onClick={() => hide('one')} data-hide-event="one">{t('Hide on all devices')}</Button>
      {repeating && <Button size="sm" variant="ghost" icon="eye-off" className="justify-start text-start" onClick={() => hide('series')} data-hide-event="series">{t('Hide every “{title}” on all devices', { title })}</Button>}
    </div>
  )
}

/** Opens the list of hidden events. */
export function openHiddenEvents(): void {
  dialog.set(true)
}

/** The Calendars menu's item that opens the list of hidden events. */
export function HiddenEventsItem() {
  return <MenuItem label={t('Events hidden on all devices')} icon="eye-off" data-hidden-events onSelect={openHiddenEvents} />
}

interface HiddenRow { key: string; title: string; when: string; ev: CalendarEvent; scope: 'one' | 'series' }

/** The dialog, mounted once beside the calendar's header (outside any menu, so a phone menu closing leaves it open). */
export function HiddenEventsDialogHost() {
  const open = dialog.use()
  if (!open) return null
  return <HiddenEventsDialog onClose={() => dialog.set(false)} />
}

export function HiddenEventsDialog({ onClose }: { onClose: () => void }) {
  const row = useUserPrefsRow()
  const all = useCalendarEvents()
  const subs = useCalendarSubscriptions()
  const rows = useMemo((): HiddenRow[] => {
    const hidden = readEventsHidden(row)
    const byId = new Map(all.map((e) => [e.id, e]))
    const out: HiddenRow[] = []
    for (const [calendarId, uid] of hidden.series) {
      const ev = all.find((e) => e.subscriptionId === calendarId && e.uid === uid)
      // A series none of whose occurrences is cached can't be named; it stays hidden until its calendar goes.
      if (ev) out.push({ key: `s:${calendarId}:${uid}`, title: ev.summary || t('Busy'), when: t('Every time'), ev, scope: 'series' })
    }
    const today = logicalToday()
    for (const [id, last] of Object.entries(hidden.occurrences).sort((a, b) => (a[1] < b[1] ? -1 : 1))) {
      const ev = byId.get(id)
      if (ev && last >= addDaysISO(today, -HIDDEN_EVENT_KEEP_DAYS)) out.push({ key: `o:${id}`, title: ev.summary || t('Busy'), when: formatShort(ev.start.date), ev, scope: 'one' })
    }
    return out
  }, [row, all])
  const calendars = subs.map((s) => s.id)
  return (
    <Dialog title={t('Events hidden on all devices')} onClose={onClose} size="md" testId="hidden-events">
      {rows.length === 0
        ? <p className="text-body text-muted">{t('No hidden events')}</p>
        : (
          <ul className="divide-y divide-default" data-hidden-list>
            {rows.map((r) => (
              <li key={r.key} className="flex items-center gap-3 py-2" data-hidden-row={r.key}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body text-strong">{r.title}</p>
                  <p className="text-meta text-muted">{r.when}</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => act(setEventHidden(currentUserPrefsRow(), { today: logicalToday(), calendars }, r.ev, r.scope, false))} data-show-hidden={r.key}>{t('Show')}</Button>
              </li>
            ))}
          </ul>
        )}
    </Dialog>
  )
}
