// New event here… (OpenSpec change calendar-event-create D6, D8): a small form for an event of a
// connected calendar that can take one: title, calendar (the last one used on this device), date,
// start and end (60 minutes from the place's quarter hour) or all-day. Times are the viewer's and
// are sent with the viewer's zone. Loaded only when the menu item is chosen.
import { useState, type FormEvent } from 'react'
import { DAY_MINUTES, formatTime as toHHMM } from '../../lib/calendar'
import type { NewEventInput } from '../../lib/calendarEventEdits'
import { addDaysISO, viewerZone } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { CalendarSubscription } from '../../lib/types'
import { Button, Dialog, DialogFooter, Field, Input, Select, Switch } from '../../ui'
import type { AddPlace } from './addHere'
import { createEventWithUndo } from './eventActions'

const LAST_KEY = 'opentodo.calendar.newEventCalendar'

function lastCalendar(): string | null {
  try { return localStorage.getItem(LAST_KEY) } catch { return null }
}
function rememberCalendar(id: string): void {
  try { localStorage.setItem(LAST_KEY, id) } catch { /* a private window: not remembered */ }
}

export interface NewEventFields {
  title: string
  calendarId: string
  date: string
  start: string
  end: string
  allDay: boolean
}

/** The form as it opens: the last calendar used (else the first), 60 minutes from the place, or all-day for a date. */
export function newEventFields(place: AddPlace, calendars: readonly CalendarSubscription[], last: string | null): NewEventFields {
  const calendarId = calendars.find((c) => c.id === last)?.id ?? calendars[0]?.id ?? ''
  if (place.start === undefined) return { title: '', calendarId, date: place.date, start: '09:00', end: '10:00', allDay: true }
  return { title: '', calendarId, date: place.date, start: toHHMM(place.start), end: toHHMM(Math.min(place.start + 60, DAY_MINUTES - 1)), allDay: false }
}

/** The event the form describes, or null while it is not one (no title, end not after start). */
export function newEventInput(f: NewEventFields, zone: string): NewEventInput | null {
  const summary = f.title.trim()
  if (!summary || !f.date) return null
  if (f.allDay) return { summary, start: { date: f.date }, end: { date: addDaysISO(f.date, 1) }, allDay: true }
  if (!f.start || !f.end || f.end <= f.start) return null
  return { summary, start: { date: f.date, time: f.start, tz: zone }, end: { date: f.date, time: f.end, tz: zone }, allDay: false }
}

export default function NewEventDialog({ place, calendars, onClose }: { place: AddPlace; calendars: readonly CalendarSubscription[]; onClose: () => void }) {
  const [f, setF] = useState(() => newEventFields(place, calendars, lastCalendar()))
  const input = newEventInput(f, viewerZone())
  const sub = calendars.find((c) => c.id === f.calendarId)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!input || !sub) return
    rememberCalendar(sub.id)
    void createEventWithUndo(sub, input)
    onClose()
  }
  return (
    <Dialog title={t('New event')} onClose={onClose} size="sm">
      <form className="space-y-3" data-new-event onSubmit={submit}>
        <Field label={t('Title')}><Input autoFocus value={f.title} maxLength={500} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label={t('Calendar')}>
          <Select value={f.calendarId} onChange={(e) => setF({ ...f, calendarId: e.target.value })}>
            {calendars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label={t('Date')}><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Switch checked={f.allDay} onChange={(allDay) => setF({ ...f, allDay })} label={t('All day')} />
        {!f.allDay && (
          <div className="flex gap-2">
            <Field label={t('Start')}><Input type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
            <Field label={t('End')}><Input type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" disabled={!input || !sub}>{t('Create')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
