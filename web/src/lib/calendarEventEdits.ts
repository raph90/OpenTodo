// Edits of connected calendars' events on this device (OpenSpec change calendar-event-edits,
// design D6). Events are server data, never ops: an edit patches the cached row at once and
// queues one command per event in `eventOutbox`; commands go to the server one at a time,
// which answers with the event as the calendar now holds it. A refusal restores the event and
// says why; a failure while online stays visible with Retry and Discard. Loaded with the
// calendar view (and by refreshEvents when a command is queued), never on the first load.
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { api, ApiError, isNetworkError } from './api'
import { db } from './db'
import { uuid } from './ids'
import { resettable } from './moduleState'
import { refreshEvents } from './calendarFeeds'
import { t } from './i18n'
import type { CalendarEvent, CalendarEventAccess, CalendarEventPatch, CalendarSubscription, EventCommand, NewCalendarEvent } from './types'

/** A delete waits this long, so the toast's Undo can cancel it. */
export const DELETE_DELAY_MS = 8_000

export type EventChange = CalendarEventPatch | { delete: true }

/** Where refusals and failures are told (the calendar view installs its toast). */
let notice: (text: string) => void = () => {}
export function onEventNotice(fn: (text: string) => void): () => void {
  notice = fn
  return () => { if (notice === fn) notice = () => {} }
}

const FIELDS = ['summary', 'start', 'end', 'allDay'] as const

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** The fields of `ev` that `patch` names, as they are now: the inverse change for Undo. */
export function inverseOf(ev: CalendarEvent, patch: CalendarEventPatch): CalendarEventPatch {
  const out: CalendarEventPatch = {}
  for (const f of FIELDS) if (f in patch) (out as Record<string, unknown>)[f] = ev[f]
  return out
}

/** Does `patch` leave `base` as it is? */
function returnsTo(base: CalendarEvent, patch: CalendarEventPatch): boolean {
  return FIELDS.every((f) => !(f in patch) || same(patch[f], base[f]))
}

export const commandKey = (connectionId: string, eventId: string) => `${connectionId}:${eventId}`

/** The id of an event made on this device and not yet in the calendar (calendar-event-create D5). */
const PENDING = 'pending:'

/** What a new event holds besides its calendar and UID. */
export type NewEventInput = Pick<NewCalendarEvent, 'summary' | 'start' | 'end' | 'allDay'>

/** Events created in this session: UID to the id the server answered with (Undo after the swap). */
const createdIds = new Map<string, string>()

/**
 * The calendars a new event can go to (calendar-event-create D1): shown calendars of a connection
 * with "Edit events in OpenTodo" on whose `caps.create` is true.
 * @internal
 */
export function creatableCalendars(subs: readonly CalendarSubscription[]): CalendarSubscription[] {
  return subs.filter((s) => s.managed === true && s.enabled && !!s.connectionId && !!s.calendarUrl && s.editEvents === true && s.caps?.create === true)
}

/** The calendars a new event can go to, live. */
export function useCreatableCalendars(): CalendarSubscription[] {
  const subs = useLiveQuery(() => db.calendarSubscriptions.toArray(), [], [] as CalendarSubscription[])
  return useMemo(() => creatableCalendars(subs), [subs])
}

/**
 * Create an event: a pending row shows at once and one create command holds it until it is sent
 * (offline it waits). The UID is made here, so a create sent again is the same create (D2).
 */
export async function createEvent(sub: CalendarSubscription, input: NewEventInput, uid: string = uuid()): Promise<CalendarEvent> {
  const { connectionId, calendarUrl } = sub
  if (!connectionId || !calendarUrl) throw new Error('calendar_not_creatable')
  const row: CalendarEvent = { id: PENDING + uid, subscriptionId: sub.id, uid, summary: input.summary, location: '', start: input.start, end: input.end, allDay: input.allDay, free: false, access: { update: true, delete: true } }
  await db.transaction('rw', [db.calendarEvents, db.eventOutbox], async () => {
    await db.calendarEvents.put(row)
    await db.eventOutbox.put({ key: commandKey(connectionId, row.id), connectionId, eventId: row.id, rev: '', base: row, patch: {}, create: { calendarUrl, uid, ...input }, notBefore: Date.now() })
  })
  void flushEventEdits()
  return row
}

/**
 * Change or delete an event: the cached row changes at once and one command per event holds
 * the change (later edits merge, a delete replaces them, an edit back to the start removes
 * it). Returns the inverse change for Undo (null for a delete: Undo cancels it with
 * cancelEventDelete). Throws when the event cannot be changed from this device.
 */
export async function editEvent(ev: CalendarEvent, change: EventChange, now = Date.now(), settle = 0): Promise<CalendarEventPatch | null> {
  let inverse: CalendarEventPatch | null = null
  await db.transaction('rw', [db.calendarEvents, db.calendarSubscriptions, db.eventOutbox], async () => {
    const sub = await db.calendarSubscriptions.get(ev.subscriptionId)
    const current = (await db.calendarEvents.get(ev.id)) ?? ev
    if (current.id.startsWith(PENDING)) {
      inverse = await changePending(sub?.connectionId, current, change, now)
      return
    }
    if (!sub?.connectionId || !current.rev) throw new Error('event_not_editable')
    const key = commandKey(sub.connectionId, current.id)
    const existing = await db.eventOutbox.get(key)
    const del = 'delete' in change
    if (!del) inverse = inverseOf(current, change)
    if (existing?.sending) {
      // In flight: the change waits and goes out against the id the server answers with.
      const next = del ? undefined : { ...(existing.next ?? {}), ...change }
      await db.eventOutbox.put({ ...existing, next, ...(del ? { patch: { delete: true }, next: undefined } : {}) })
    } else {
      const base = existing?.base ?? current
      const patch: EventChange = del ? { delete: true } : { ...(existing && !('delete' in existing.patch) ? existing.patch : {}), ...change }
      if (!del && returnsTo(base, patch as CalendarEventPatch)) await db.eventOutbox.delete(key)
      else await db.eventOutbox.put({ key, connectionId: sub.connectionId, eventId: current.id, rev: existing?.rev ?? current.rev, base, patch, notBefore: del ? now + DELETE_DELAY_MS : now + settle })
    }
    if (del) await db.calendarEvents.delete(current.id)
    else await db.calendarEvents.put({ ...current, ...change })
  })
  // A delete waits for Undo; keys wait to settle, so several presses go out as one request.
  const wait = 'delete' in change ? DELETE_DELAY_MS : settle
  if (wait) setTimeout(() => void flushEventEdits(), wait + 50)
  else void flushEventEdits()
  return inverse
}

/**
 * Has this create been sent at least once? Then it may be in the calendar already (a lost answer,
 * a failure after the calendar wrote it), whether or not it is in flight now (final review I1).
 */
const claimed = (cmd: EventCommand) => !!cmd.sending || cmd.sentAt !== undefined

/**
 * A change of an event not yet in the calendar (calendar-event-create D5): merged into its create
 * before it is ever sent (a delete cancels it for good). Once sent, it may have landed: a change
 * waits in `next` and a delete in `patch`, and both follow the answer (or a refresh that finds the
 * UID) against the calendar's id; the delete keeps the usual Undo window.
 */
async function changePending(connectionId: string | undefined, current: CalendarEvent, change: EventChange, now: number): Promise<CalendarEventPatch | null> {
  const cmd = connectionId ? await db.eventOutbox.get(commandKey(connectionId, current.id)) : undefined
  if (!cmd?.create) throw new Error('event_not_editable')
  if ('delete' in change) {
    if (claimed(cmd)) await db.eventOutbox.put({ ...cmd, patch: { delete: true }, failed: undefined, notBefore: now + DELETE_DELAY_MS })
    else await db.eventOutbox.delete(cmd.key)
    await db.calendarEvents.delete(current.id)
    return null
  }
  const row = { ...current, ...change }
  if (claimed(cmd)) await db.eventOutbox.put({ ...cmd, next: { ...(cmd.next ?? {}), ...change } })
  else await db.eventOutbox.put({ ...cmd, base: row, create: { ...cmd.create, ...change } })
  await db.calendarEvents.put(row)
  return inverseOf(current, change)
}

/** Cancel a create never sent: its command and pending row go. False once it has been sent. */
async function cancelCreate(key: string): Promise<boolean> {
  return db.transaction('rw', [db.calendarEvents, db.eventOutbox], async () => {
    const cmd = await db.eventOutbox.get(key)
    if (!cmd?.create || claimed(cmd)) return false
    await db.eventOutbox.delete(key)
    await db.calendarEvents.delete(cmd.eventId)
    return true
  })
}

/** Create an event and return its Undo: it cancels the create before it is sent, and deletes the event after. */
export async function createEventUndoable(sub: CalendarSubscription, input: NewEventInput): Promise<() => Promise<void>> {
  const row = await createEvent(sub, input)
  const key = commandKey(sub.connectionId!, row.id)
  return async () => {
    if (await cancelCreate(key)) return
    if ((await db.eventOutbox.get(key))?.create) {
      try {
        await editEvent(row, { delete: true }) // sent once: the delete follows against the answered id
        return
      } catch {
        // answered in the meantime: delete the event it became, below
      }
    }
    const id = createdIds.get(row.uid)
    const now = (id ? await db.calendarEvents.get(id) : undefined)
      ?? await db.calendarEvents.where('subscriptionId').equals(row.subscriptionId).filter((r) => r.uid === row.uid && !r.id.startsWith(PENDING)).first()
    if (!now) return
    await editEvent(now, { delete: true }, Date.now() - DELETE_DELAY_MS) // Undo itself was the wait
    await flushEventEdits()
  }
}

/**
 * Change an event and return its Undo: the inverse change on the event as it is then (found by
 * its UID, since a move gives it a new id once the server answers), or the delete cancelled.
 */
export async function editEventUndoable(ev: CalendarEvent, change: EventChange, settle = 0): Promise<() => Promise<unknown>> {
  if ('delete' in change) {
    await editEvent(ev, change)
    return () => cancelEventDelete(ev)
  }
  const inverse = await editEvent(ev, change, Date.now(), settle)
  return async () => {
    const now = await db.calendarEvents.where('subscriptionId').equals(ev.subscriptionId).filter((r) => r.uid === ev.uid).first()
    if (now && inverse) await editEvent(now, inverse)
  }
}

/** Undo an assistant's change (calendar-event-edits D12): the server restores it; the row is swapped. */
export async function undoAssistantEdit(ev: CalendarEvent): Promise<void> {
  const sub = await db.calendarSubscriptions.get(ev.subscriptionId)
  if (!sub?.connectionId) return
  const res = await api.undoCalendarEvent(sub.connectionId, ev.id)
  await db.transaction('rw', [db.calendarEvents], async () => {
    await db.calendarEvents.delete(res.replaces)
    await db.calendarEvents.put(res.event)
  })
}

/**
 * Undo of a delete that was not sent yet: the command goes and the event comes back. A pending
 * event's delete rides on its create (which still goes out), or once the create was answered, on
 * the follow-up command for the calendar's id (found by UID).
 */
export async function cancelEventDelete(ev: CalendarEvent): Promise<boolean> {
  return db.transaction('rw', [db.calendarEvents, db.calendarSubscriptions, db.eventOutbox], async () => {
    const sub = await db.calendarSubscriptions.get(ev.subscriptionId)
    const conn = sub?.connectionId
    if (!conn) return false
    let cmd = await db.eventOutbox.get(commandKey(conn, ev.id))
    if (cmd?.create) {
      if (!('delete' in cmd.patch)) return false
      await db.eventOutbox.put({ ...cmd, patch: {}, notBefore: Date.now() })
      await db.calendarEvents.put({ ...cmd.base, ...cmd.next })
      return true
    }
    if (!cmd && ev.id.startsWith(PENDING)) cmd = await db.eventOutbox.filter((c) => c.connectionId === conn && !c.create && c.base.uid === ev.uid && c.base.subscriptionId === ev.subscriptionId).first()
    if (!cmd || cmd.sending || !('delete' in cmd.patch)) return false
    await db.eventOutbox.delete(cmd.key)
    await db.calendarEvents.put(cmd.base)
    return true
  })
}

/** Refusals that drop the command and restore the event, with what the toast says. */
export function refusalText(err: ApiError, ev: CalendarEvent): string {
  const title = ev.summary || t('Busy')
  switch (err.code) {
    case 'event_changed': return t('{title} changed in your calendar; your edit was not applied', { title })
    case 'event_gone': return t('{title} is no longer in your calendar', { title })
    case 'event_edits_off': return t('Editing events is off for this connection')
    case 'calendar_read_only': return t('This calendar is read-only')
    case 'event_not_editable': return eventAccessText(err.serverMessage.split(': ').pop() as CalendarEventAccess['reason'])
  }
  return err.message
}

const REFUSED = new Set([400, 403, 404, 409, 422])

let flushing: Promise<void> | null = null

/**
 * Send what is due, one command at a time, oldest first. Offline, everything waits; a command
 * that fails while online is marked failed and waits for Retry or Discard.
 */
export function flushEventEdits(): Promise<void> {
  if (flushing) {
    again = true // asked while running: look once more when this run ends
    return flushing
  }
  flushing = (async () => {
    try {
      do {
        again = false
        await sendDue()
      } while (again)
    } finally {
      flushing = null
    }
  })()
  return flushing
}

let again = false
resettable('calendarEventEdits', () => { flushing = null; again = false; notice = () => {}; createdIds.clear() })

/** A claim older than this was left by a closed tab or a crash, and is taken again. */
export const STALE_SEND_MS = 2 * 60_000

async function sendDue(): Promise<void> {
  for (;;) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    const cmd = await claimDue()
    if (!cmd) return
    if (!(await sendOne(cmd))) return
  }
}

/**
 * Take the oldest due command for this tab: checked and marked in one transaction, so two
 * tabs never send the same command (IndexedDB runs read-write transactions on a store one at
 * a time, across tabs). A command marked sending long ago is due again.
 */
function claimDue(): Promise<EventCommand | null> {
  return db.transaction('rw', [db.eventOutbox], async () => {
    const now = Date.now()
    const due = (await db.eventOutbox.where('notBefore').belowOrEqual(now).toArray())
      .filter((c) => !c.failed && (!c.sending || (c.sentAt ?? 0) <= now - STALE_SEND_MS))
    if (!due.length) return null
    const cmd = { ...due[0], sending: true, sentAt: now }
    await db.eventOutbox.put(cmd)
    return cmd
  })
}

/**
 * A create (calendar-event-create D5): the pending row is swapped for the calendar's event in one
 * transaction; a change or a delete made while it was in flight follows against the new id.
 */
async function sendCreate(cmd: EventCommand, create: NewCalendarEvent): Promise<boolean> {
  const res = await api.createCalendarEvent(cmd.connectionId, create)
  createdIds.set(create.uid, res.event.id)
  await db.transaction('rw', [db.calendarEvents, db.eventOutbox], async () => {
    const latest = await db.eventOutbox.get(cmd.key)
    await db.eventOutbox.delete(cmd.key)
    await db.calendarEvents.delete(cmd.eventId)
    await db.calendarEvents.put(res.event)
    const follow = { key: commandKey(cmd.connectionId, res.event.id), connectionId: cmd.connectionId, eventId: res.event.id, rev: res.event.rev ?? '', base: res.event }
    if (latest && 'delete' in latest.patch) {
      // The delete keeps the Undo window it was given (final review M5).
      await db.eventOutbox.put({ ...follow, patch: { delete: true }, notBefore: latest.notBefore })
      await db.calendarEvents.delete(res.event.id)
    } else if (latest?.next) {
      await db.eventOutbox.put({ ...follow, patch: latest.next, notBefore: Date.now() })
      await db.calendarEvents.put({ ...res.event, ...latest.next })
    }
  })
  return true
}

/** One command this tab claimed; false stops the loop (offline). */
async function sendOne(cmd: EventCommand): Promise<boolean> {
  try {
    if (cmd.create) return await sendCreate(cmd, cmd.create)
    if ('delete' in cmd.patch) {
      await api.deleteCalendarEvent(cmd.connectionId, cmd.eventId, cmd.rev)
      await db.eventOutbox.delete(cmd.key)
      return true
    }
    const res = await api.updateCalendarEvent(cmd.connectionId, cmd.eventId, { ...cmd.patch, rev: cmd.rev })
    await db.transaction('rw', [db.calendarEvents, db.eventOutbox], async () => {
      const latest = await db.eventOutbox.get(cmd.key)
      await db.eventOutbox.delete(cmd.key)
      await db.calendarEvents.delete(res.replaces)
      await db.calendarEvents.put(res.event)
      // A created event moved by its first edit: its Undo finds the new id.
      if (createdIds.get(res.event.uid) === res.replaces) createdIds.set(res.event.uid, res.event.id)
      if (latest && 'delete' in latest.patch) {
        // Deleted while the edit was in flight: the delete follows against the new id.
        await db.eventOutbox.put({ ...latest, key: commandKey(cmd.connectionId, res.event.id), eventId: res.event.id, rev: res.event.rev ?? '', base: res.event, sending: false })
        await db.calendarEvents.delete(res.event.id)
      } else if (latest?.next) {
        await db.eventOutbox.put({ key: commandKey(cmd.connectionId, res.event.id), connectionId: cmd.connectionId, eventId: res.event.id, rev: res.event.rev ?? '', base: res.event, patch: latest.next, notBefore: Date.now() })
        await db.calendarEvents.put({ ...res.event, ...latest.next })
      }
    })
    return true
  } catch (err) {
    if (isNetworkError(err) && typeof navigator !== 'undefined' && navigator.onLine === false) {
      await db.eventOutbox.update(cmd.key, { sending: false })
      return false
    }
    if (err instanceof ApiError && REFUSED.has(err.status)) {
      await restore(cmd)
      notice(cmd.create && err.code === 'calendar_read_only' ? t('This calendar did not accept the event') : refusalText(err, cmd.base))
      void refreshEvents()
      return true
    }
    // A failure while online is not retried alone: Retry or Discard (review fixes).
    await db.eventOutbox.update(cmd.key, { sending: false, failed: err instanceof ApiError ? err.code : 'unreachable' })
    notice(t('{title} could not be saved to your calendar', { title: cmd.base.summary || t('Busy') }))
    return true
  }
}

async function restore(cmd: EventCommand): Promise<void> {
  await db.transaction('rw', [db.calendarEvents, db.eventOutbox], async () => {
    await db.eventOutbox.delete(cmd.key)
    // A refused or discarded create leaves nothing; an edit puts the event back as it was.
    if (cmd.create) await db.calendarEvents.delete(cmd.eventId)
    else await db.calendarEvents.put(cmd.base)
  })
}

/** Send a failed command again. */
export async function retryEventEdit(key: string): Promise<void> {
  await db.eventOutbox.update(key, { failed: undefined, sending: false, notBefore: Date.now() })
  await flushEventEdits()
}

/** Drop a failed command and show the event as it was. */
export async function discardEventEdit(key: string): Promise<void> {
  const cmd = await db.eventOutbox.get(key)
  if (cmd) await restore(cmd)
}

/** The queued commands by event id, live. */
export function useEventCommands(): Map<string, EventCommand> {
  const rows = useLiveQuery(() => db.eventOutbox.toArray(), [], [])
  return new Map(rows.map((c) => [c.eventId, c]))
}

/** Why an event cannot be changed, for its tooltip and popover. */
export function eventAccessText(reason: CalendarEventAccess['reason'] | undefined): string {
  switch (reason) {
    case 'edits_off': return t('Editing events is off for this connection')
    case 'calendar_read_only': return t('This calendar is read-only')
    case 'recurring': return t('Repeating events are read-only for now')
    case 'has_guests': return t('This event has guests')
    case 'not_organizer': return t('Someone else organised this event')
    case 'no_etag':
    case 'refresh_pending': return t('This event can be changed after the next sync')
  }
  return t('From a subscribed calendar. Edit it in its own app.')
}

if (typeof window !== 'undefined') window.addEventListener('online', () => void flushEventEdits())
