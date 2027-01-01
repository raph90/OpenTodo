// A habit's reminder times (habits D6, habit reminders): pure, small, and read by Today's timeline
// and the calendar, so they load without the habit actions (fork: habit-reminder-instances, bundle budget).
import { addDaysISO } from './dateParts'
import { nameId, occurrenceId } from './ids'
import type { Due, Reminder, Task } from './types'

/** Invert habitViewDate for the firing day. The current due may already have
 * advanced. Amount habits keep their tally day even when their due is zoned. */
export function reminderOccurrences(task: Task, day: string, dayStart: number, localDue: (due: Due) => Due): string[] {
  const due = task.due
  const amount = (task.habit_amount ?? 0) > 0 && task.habit_mode !== 'avoid'
  if (!due?.tz || !due.time || amount) return [occurrenceId(task.id, day)]
  // Two series dates can share a logical day at rollback. Only a recorded
  // outcome settles it; the first matching date may not even be scheduled.
  const ids: string[] = []
  for (const offset of [0, 1, -1, 2, -2]) {
    const date = addDaysISO(day, offset)
    const local = localDue({ ...due, date })
    const viewed = local.time && minutesOf(local.time) < dayStart ? addDaysISO(local.date, -1) : local.date
    if (viewed === day) ids.push(occurrenceId(task.id, date))
  }
  return ids
}

/** How many more reminder times a habit takes beside Remind me (#2459). */
export const MAX_REMIND_ALSO = 5

/** The id of the n-th later reminder of a habit (1-based, #2459): the same on every device. */
export function habitExtraReminderId(taskId: string, n: number): string {
  return nameId('habit-reminder', `${taskId}:${n}`)
}

export const minutesOf = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }

export const hhmmOf = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/** The later times a habit is reminded at (#2459): its later reminders after the due time, the same day, in order. */
export function remindAlsoOf(task: Pick<Task, 'id' | 'due'> | null | undefined, reminders: readonly Reminder[]): string[] {
  const time = task?.due?.time
  if (!task || !time) return []
  const base = minutesOf(time)
  const out: number[] = []
  for (let n = 1; n <= MAX_REMIND_ALSO; n++) {
    const r = reminders.find((x) => x.id === habitExtraReminderId(task.id, n))
    const off = r && !r.deleted_at && r.kind === 'relative' ? r.offset_minutes ?? 0 : 0
    if (off > 0 && base + off < 24 * 60) out.push(base + off)
  }
  return out.sort((a, b) => a - b).map(hhmmOf)
}

/** The id of the form's reminder on a habit (habits-complete D6): the same on every device. */
export function habitReminderId(taskId: string): string {
  return nameId('habit-reminder', taskId)
}

export const atDue = (r: Pick<Reminder, 'kind' | 'offset_minutes' | 'deleted_at'>) => !r.deleted_at && r.kind === 'relative' && r.offset_minutes === 0

/** What Remind me at shows (D6): the due time while the habit has a live reminder at it, else nothing. */
export function remindTimeOf(task: Pick<Task, 'due'> | null | undefined, reminders: readonly Reminder[]): string {
  return task?.due?.time && reminders.some(atDue) ? task.due.time : ''
}
