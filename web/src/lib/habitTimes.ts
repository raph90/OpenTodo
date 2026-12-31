// A habit's times (OpenSpec change habit-times D1, D8): habit_times when set, else the times its
// reminders give (Remind at + Also at, as before this change); only a set habit_times makes instances. Pure and small: read by Today,
// the calendar and the Habits page.
import { habitGoal, isAvoidHabit } from './habits'
import { habitExtraReminderId, habitReminderId, hhmmOf, MAX_REMIND_ALSO, minutesOf, remindAlsoOf, remindTimeOf } from './habitReminders'
import { nameId } from './ids'
import type { Change } from './ops'
import { dueInstant, relativeFireAt } from './reminderTime'
import type { Due, HabitInstance, Reminder, Task } from './types'

export const MAX_HABIT_TIMES = 1 + MAX_REMIND_ALSO
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

/** Valid "HH:MM" times only, distinct, sorted, at most MAX_HABIT_TIMES. */
export function normaliseTimes(times: readonly string[]): string[] {
  return [...new Set(times.filter((x) => HHMM.test(x)))].sort().slice(0, MAX_HABIT_TIMES)
}

/** The habit's times: its own field when set, else its reminder times (D8). */
export function habitTimesOf(task: Pick<Task, 'id' | 'due'> & { habit_times?: readonly string[] | null }, reminders: readonly Reminder[]): string[] {
  if (task.habit_times?.length) return normaliseTimes(task.habit_times)
  const own = reminders.filter((r) => r.task_id === task.id)
  return normaliseTimes([remindTimeOf(task, own), ...remindAlsoOf(task, own)].filter(Boolean))
}

/**
 * Whether the habit's days are made of instances (D1, D3, D8): only once its own `habit_times`
 * is set (two or more valid times) and it has no daily amount. A habit without them keeps its
 * old meaning even with several reminder times: rows at each, one check-in keeps the day.
 */
export function hasInstances(task: Pick<Task, 'habit_amount' | 'habit_mode'> & { habit_times?: readonly string[] | null }, times: readonly string[]): boolean {
  return !isAvoidHabit(task) && !!task.habit_times?.length && times.length >= 2 && habitGoal(task) === 0
}

/** How long before each time a habit reminds (null: off). */
export type RemindBefore = null | 0 | 5 | 10 | 15 | 30
const BEFORE = [0, 5, 10, 15, 30] as const
const reminderIds = (taskId: string) => [habitReminderId(taskId), ...Array.from({ length: MAX_REMIND_ALSO }, (_, n) => habitExtraReminderId(taskId, n + 1))]

/** Shared check-ins keep the regular offset on each reminder. Only the firing
 * for the matching date and scheduled time follows a move. */
export function habitFireAt(id: string, due: Due, time: string | undefined, offset: number | null, records: readonly HabitInstance[]) {
  const move = records.find((r) => r.series_id === id && r.date === due.date && r.time === time && !r.deleted_at && r.outcome === 'open')
  if (!move?.moved_to || !due.time || !time) return relativeFireAt(due, offset)
  return relativeFireAt({ ...due, time: move.moved_to }, (offset ?? 0) - (minutesOf(time) - minutesOf(due.time)))
}

/** One reminder per time, all the same minutes before it (habit-times D5): the first time's is the habit's own reminder. */
export function planTimesReminders(taskId: string, due: Due, times: readonly string[], before: RemindBefore, reminders: readonly Reminder[], now: number, moves: readonly HabitInstance[] = []): Change[] {
  const base = due.time ? minutesOf(due.time) : null
  const out: Change[] = []
  reminderIds(taskId).forEach((id, k) => {
    const own = reminders.find((r) => r.id === id)
    const time = times[k]
    if (before === null || base === null || time === undefined) {
      if (own && !own.deleted_at) out.push({ entity: 'reminder', entityId: id, patch: { deleted_at: now } })
      return
    }
    const off = minutesOf(time) - base - before
    const fire = habitFireAt(taskId, due, time, off, moves)
    if (own && !own.deleted_at && own.kind === 'relative' && own.offset_minutes === off && own.fire_at === fire) return
    out.push({ entity: 'reminder', entityId: id, patch: own
      ? { kind: 'relative', offset_minutes: off, fire_at: fire, delivered_at: null, dismissed_at: null, deleted_at: null }
      : { task_id: taskId, kind: 'relative', offset_minutes: off, fire_at: fire, delivered_at: null, dismissed_at: null, created_at: now, deleted_at: null } })
  })
  return out
}

/**
 * The minutes before each time the habit reminds, read from its first reminder (null: none).
 * That reminder is relative to the due time, which the form keeps at the first time (D7).
 */
export function remindBeforeOf(task: Pick<Task, 'id'>, reminders: readonly Reminder[]): RemindBefore {
  const r = reminders.find((x) => x.id === habitReminderId(task.id) && !x.deleted_at && x.kind === 'relative')
  if (!r) return null
  const b = -(r.offset_minutes ?? 0)
  return (BEFORE as readonly number[]).includes(b) ? (b as RemindBefore) : 0
}

/** The id of the one-off reminder of a moved instance. */
export const instanceReminderId = (instanceId: string): string => nameId('habit-instance-reminder', instanceId)

/** The time a one-off reminder fires for an instance moved to `to`: `before` minutes ahead, never before midnight. */
export const movedReminderTime = (to: string, before: number): string => hhmmOf(Math.max(0, minutesOf(to) - before))

/**
 * The writes of a moved instance's one-off reminder (D5): set `before` minutes ahead of `to` on
 * `date` while the habit reminds (`before` not null) and that is still ahead, else taken back.
 * None when the reminder already stands so. `own`: the instance's one-off, when it has one.
 */
export function planMovedReminder(seriesId: string, date: string, instanceId: string, to: string | null, before: RemindBefore, own: Reminder | undefined, now: number): Change[] {
  const id = instanceReminderId(instanceId)
  const live = own && !own.deleted_at ? own : undefined
  const fire_at = to === null || before === null ? null : dueInstant({ date, time: movedReminderTime(to, before) })
  if (fire_at === null || fire_at <= now) return live ? [{ entity: 'reminder', entityId: id, patch: { deleted_at: now } }] : []
  if (live && live.kind === 'absolute' && live.fire_at === fire_at && live.delivered_at == null && live.dismissed_at == null) return []
  const patch = { kind: 'absolute', offset_minutes: null, fire_at, delivered_at: null, dismissed_at: null, deleted_at: null }
  return [{ entity: 'reminder', entityId: id, patch: own ? patch : { task_id: seriesId, created_at: now, ...patch } }]
}
