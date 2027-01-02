// Writing a habit day's instances (OpenSpec change habit-times D3, D4): one batch and one Undo
// per action; the instance that keeps the day writes the day record in the same batch (checkIn's extra).
import { withPlaceLock } from './placeLock'
import { t } from './i18n'
import { db } from './db'
import { applyChanges, checkIn } from './habitActions'
import { refreshHabitReminders } from './undo'
import { completesDay, dayInstances, instanceId, nextPending, placementsOf, placeTarget, planInstance, timeReminderIndex, type DayInstance, type InstanceState } from './habitInstances'
import { habitTimesOf, hasInstances, instanceReminderId, planMovedReminder, remindBeforeOf } from './habitTimes'
import type { Change } from './ops'
import type { Reminder, Task } from './types'
import { habitReminderId, habitExtraReminderId, minutesOf } from './habitReminders'
import { relativeFireAt } from './reminderTime'
import { logicalDay, logicalToday } from './dates'
import { pieceFor } from './habits'
import { habitCheckDay } from './habitDay'
import { occurrenceId } from './ids'
import { lineageRows } from './lineageRows'
import { withSlotLock } from './slotLock'
import { hlcSeed } from './hlc'

type Opts = { today?: string; now?: number }

async function load(seriesId: string, date: string) {
  const series = await db.tasks.get(seriesId)
  if (!series) return null
  const reminders = await db.reminders.where('task_id').equals(seriesId).toArray()
  const times = habitTimesOf(series, reminders.filter((r) => !r.deleted_at))
  const records = await db.habitInstances.where('series_id').equals(seriesId).toArray()
  return { series, times, reminders, records, list: dayInstances(seriesId, date, times, records) }
}

/** The one-off reminder of a moved instance (D5): set at its new time when the habit reminds, taken back with the move. */
function movedReminder(seriesId: string, today: string, target: DayInstance, to: string | null, series: Task, reminders: readonly Reminder[], now: number): Change[] {
  const own = reminders.find((r) => r.id === instanceReminderId(target.id))
  return planMovedReminder(seriesId, today, target.id, to, remindBeforeOf(series, reminders.filter((r) => !r.deleted_at)), own, now)
}

const kept = (s: InstanceState) => s === 'done' || s === 'tiny'

/** Only a day record proves a check-in; a later due date may simply be the upcoming schedule. */
async function dayKept(series: Task, today: string): Promise<boolean> {
  const rows = await lineageRows(series.id)
  const date = habitCheckDay(series, today, rows)
  if (!date) return false
  const record = await db.tasks.get(occurrenceId(pieceFor(series, rows, date).id, date))
  return !!record && !record.deleted_at && !!record.completed_at
}

async function setState(seriesId: string, time: string | null, to: Exclude<InstanceState, 'pending'>, tiny: boolean, o: Opts) {
  const today = o.today ?? logicalToday()
  const now = o.now ?? Date.now()
  const s = await load(seriesId, today)
  if (!s) return null
  // A habit without instances (one time, or an amount habit) checks in as before.
  if (!hasInstances(s.series, s.times)) return to === 'skipped' ? null : checkIn(seriesId, tiny, { today, now })
  const target: DayInstance | null = time ? s.list.find((i) => i.time === time) ?? null : nextPending(s.list)
  if (!target) return null
  const write = planInstance(target, seriesId, today, { outcome: to, completed_at: now }, now)
  const quiet = movedReminder(seriesId, today, target, null, s.series, s.reminders, now)
  // The instance that keeps the day writes the day record with it; one already kept never
  // checks in again (the series has moved on by then), nor does a day already kept as a whole
  // (Check in, log_habit, another device).
  if (!kept(target.state) && completesDay(s.list, target, to) && !(await dayKept(s.series, today))) {
    const anyTiny = to === 'tiny' || s.list.some((i) => i.state === 'tiny')
    return checkIn(seriesId, anyTiny, { today, now, extra: [write, ...quiet] })
  }
  return applyChanges([write, ...quiet], to === 'skipped' ? t('Skipped {time}', { time: target.at }) : t('Checked in {time}', { time: target.at }))
}

/** Check in one instance (`time` null: the next pending one), or the tiny version. */
export const checkInInstance = (seriesId: string, time: string | null, tiny = false, o: Opts = {}) => setState(seriesId, time, tiny ? 'tiny' : 'done', tiny, o)

/**
 * Done on a reminder notification (I1, D3/D8): on a habit made of instances it checks in the
 * instance that reminder serves (the habit's reminder the first time, its n-th later reminder the
 * n-th time, or the record standing in for that time; a moved instance's one-off that instance).
 * A time's reminder that serves nothing does nothing; any other reminder checks in the next
 * pending one. An instance already checked in or skipped is left alone. Any other habit checks in as before.
 */
export async function checkInFromReminder(seriesId: string, reminderId: string, o: Opts & { firedAt?: number } = {}) {
  const today = o.today ?? logicalToday()
  const s = await load(seriesId, today)
  if (!s) return null
  if (!hasInstances(s.series, s.times)) return checkIn(seriesId, false, { today, now: o.now })
  // A notification from an earlier day served that day's instance, never today's (#42 C20).
  if (o.firedAt !== undefined && logicalDay(o.firedAt) < today) return null
  const k = timeReminderIndex(seriesId, s.times, reminderId)
  // A time's reminder acts on its instance, else on the record standing in for it since a Times edit; neither: nothing.
  const target = k >= 0
    ? s.list.find((i) => i.time === s.times[k]) ?? s.list.find((i) => i.standsFor === s.times[k])
    : s.list.find((i) => instanceReminderId(i.id) === reminderId)
  if ((k >= 0 && !target) || (target && target.state !== 'pending')) return null
  return checkInInstance(seriesId, target?.time ?? null, false, { today, now: o.now })
}

/** Skip one instance (`time` null: the next pending one); a skipped instance means the day is not kept. */
export const skipInstance = (seriesId: string, time: string | null, o: Opts = {}) => setState(seriesId, time, 'skipped', false, o)

/** Move one instance within its day: its set time stays its key; `to === time` moves it back. */
export async function moveInstance(seriesId: string, time: string, to: string, o: Opts = {}) {
  const today = o.today ?? logicalToday()
  const now = o.now ?? Date.now()
  const s = await load(seriesId, today)
  if (!s || !s.series.habit || s.series.completed_at || s.series.deleted_at) return null
  if (s.series.project_id && (await db.memberships.get(s.series.project_id))?.role === 'viewer') return null
  const { series, times, reminders } = s
  const separate = hasInstances(series, times)
  const due = series.due
  const scheduled = times.length ? times : due?.time ? [due.time] : []
  // Shared check-ins have no per-time progress to carry across a schedule edit.
  // Ignore obsolete keys, just as the calendar does when displaying a move.
  const current = separate ? s.list : dayInstances(seriesId, today, scheduled, s.records.filter((r) => scheduled.includes(r.time)))
  const target = current.find((i) => i.time === time)
  if (!target || target.state !== 'pending') return null
  if (target.at === to) {
    // Already at that time: dropped there out of a slot, it only leaves the slot (an undoable step).
    if (!separate) return null
    return withSlotLock(() => db.transaction('rw', db.tables, async () => {
      // Read again under the lock: checked in or moved meanwhile (another device), it stays as it is.
      const f = await freshPending(seriesId, today, time)
      if (!f || f.target.at !== to) return null
      const unslot = await unslotChanges(today, f.target.id, to)
      return unslot.length ? applyChanges(unslot, t('Moved to {time}', { time: to })) : null
    }))
  }
  if (!separate) {
    // One check-in, possibly several reminders. Move only this firing. The relative
    // offset stays intact so reminderFollowUps restores the schedule on rollover.
    if (!due?.time || due.date > today) return null
    const changes = [planInstance(target, seriesId, today, { moved_to: to === time ? null : to }, now)]
    const k = scheduled.indexOf(time)
    const id = k === 0 ? habitReminderId(seriesId) : habitExtraReminderId(seriesId, k)
    for (const r of reminders) {
      if (r.deleted_at || r.kind !== 'relative' || (scheduled.length > 1 && r.id !== id)) continue
      const offset = (r.offset_minutes ?? 0) - (minutesOf(time) - minutesOf(due.time))
      const fire = relativeFireAt({ ...due, date: today, time: to }, offset)
      changes.push({ entity: 'reminder', entityId: r.id, patch: { fire_at: fire, delivered_at: null, dismissed_at: fire !== null && fire <= now ? now : null } })
    }
    return applyChanges(changes, t('Moved to {time}', { time: to }))
  }
  const back = to === time
  // Moved to a time on the grid, an instance put in a slot leaves it, in the same Undo: the lists
  // read and written in one transaction, so a sync between them never restores or drops an entry.
  // The move, the slot edit and the Undo entry commit together; the phone's reminders are published
  // after (a native call inside would let the transaction commit before the Undo entry is written).
  // The instance is read again under the lock: checked in or moved meanwhile, nothing is written.
  // Under the slot lock as adds to a slot are: one that read the list before this removal never writes it back.
  const out = await withSlotLock(() => db.transaction('rw', db.tables, async () => {
    const f = await freshPending(seriesId, today, time)
    // Moved meanwhile (another device): that newer time stands.
    if (!f || f.target.at !== target.at) return null
    const moved = [planInstance(f.target, seriesId, today, { moved_to: back ? null : to }, now), ...movedReminder(seriesId, today, f.target, back ? null : to, f.s.series, f.s.reminders, now)]
    return { moved, r: await applyChanges([...moved, ...await unslotChanges(today, f.target.id, to)], t('Moved to {time}', { time: to }), { publishLater: true }) }
  }))
  if (!out) return null
  await refreshHabitReminders(out.moved)
  return out.r
}

/** Today's instance of `seriesId` at `time`, read as stored now, if it is still pending (separate instances only). */
async function freshPending(seriesId: string, today: string, time: string) {
  const s = await load(seriesId, today)
  if (!s || !s.series.habit || s.series.completed_at || s.series.deleted_at || !hasInstances(s.series, s.times)) return null
  const target = s.list.find((i) => i.time === time)
  return target && target.state === 'pending' ? { s, target } : null
}

/** The slot edits that take instance `id` out of the day's slots, read as stored (inside the caller's write transaction). */
async function unslotChanges(today: string, id: string, to: string) {
  // A drop that stays inside a slot's time keeps it there; one outside it leaves.
  const at = minutesOf(to)
  const leave = (await db.slots.where('date').equals(today).toArray())
    .filter((x) => !x.deleted_at && (x.task_ids ?? []).includes(id) && !(minutesOf(x.start) <= at && at < minutesOf(x.start) + (x.minutes ?? 0)))
  // Stamped after the lists and the instance stored now, whatever this tab's clock has seen: another tab's
  // newer order never outranks the removal, nor a newer record the move.
  for (const x of leave) hlcSeed(x._clock?.task_ids?.ts ?? 0)
  const rec = await db.habitInstances.get(id)
  for (const f of ['moved_to', 'outcome', 'deleted_at'] as const) hlcSeed(rec?._clock?.[f]?.ts ?? 0)
  return leave.map((x) => ({ entity: 'slot' as const, entityId: x.id, patch: { task_ids: x.task_ids.filter((y) => y !== id) } }))
}

/**
 * Place today's next unplaced time of a habit at `to` (OpenSpec change today-habit-deck D3):
 * an instance's move, a one-time habit's move, or an untimed habit's record keyed by the empty
 * set time, which gives it `to` for today only and no reminder. Null when nothing is left to place
 * or the person only views the habit's project. `from` is the set time moved ('' for an untimed habit).
 */
type Placed = { entry: { id: string }; label: string; from: string; many?: boolean } | null
// One placement at a time (PR 222 review): each reads the day's records and picks its key only after the
// last one is written, across the tabs of this device (Web Locks, as tallyLock does), so two quick drags never
// take the same key.
export function placeHabit(seriesId: string, to: string, o: Opts & { key?: string } = {}): Promise<Placed> {
  return withPlaceLock(() => placeNow(seriesId, to, o))
}

async function placeNow(seriesId: string, to: string, o: Opts & { key?: string }): Promise<Placed> {
  const today = o.today ?? logicalToday()
  const now = o.now ?? Date.now()
  const s = await load(seriesId, today)
  if (!s) return null
  if (s.series.project_id && (await db.memberships.get(s.series.project_id))?.role === 'viewer') return null
  const untimed = !s.series.due?.time && !s.times.length
  // A habit placed several times a day: its block names its placement, the row places the next one (calendar-habit-placements D4).
  const many = untimed && placementsOf(s.series, s.times) > 1
  const key = many ? o.key ?? null : ''
  const placedId = instanceId(seriesId, today, key ?? '')
  // An untimed habit already placed today moves again from its block (today-habit-deck D3).
  const replace = untimed && key !== null && s.records.some((r) => r.id === placedId && !r.deleted_at && r.moved_to && r.outcome === 'open')
  const from = replace ? key : placeTarget(s.series, s.times, s.records, today)
  if (from === null) return null
  if (untimed) {
    // An untimed habit's placement: the record of its key, "" or, placed several times a day, "#2"… (today-habit-deck D3, calendar-habit-placements D2).
    const id = instanceId(seriesId, today, from)
    const record = s.records.find((r) => r.id === id && !r.deleted_at) ?? null
    const write = planInstance({ id, time: from, at: '', state: 'pending', record }, seriesId, today, { moved_to: to }, now)
    const r = await applyChanges([write], t('{title} at {time}', { title: s.series.title, time: to }))
    return r ? { ...r, from, many } : null
  }
  if (from !== '' && from !== to) {
    const r = await moveInstance(seriesId, from, to, { today, now })
    return r ? { ...r, from } : null
  }
  if (from !== '') {
    // Placed at its own time: recorded as placed, so the next drag takes the next time (the calendar's move back still clears it).
    const target = s.list.find((i) => i.time === from) ?? dayInstances(seriesId, today, [from], s.records)[0]
    if (!target) return null
    // A placed instance's regular reminder is quiet, so it gets its one-off reminder, as a move does.
    const remind = hasInstances(s.series, s.times) ? movedReminder(seriesId, today, target, to, s.series, s.reminders, now) : []
    const r = await applyChanges([planInstance(target, seriesId, today, { moved_to: to }, now), ...remind], t('{title} at {time}', { title: s.series.title, time: to }))
    return r ? { ...r, from } : null
  }
  return null
}
