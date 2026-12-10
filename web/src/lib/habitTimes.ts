// A habit's times (OpenSpec change habit-times D1, D8): habit_times when set, else the times its
// reminders give (Remind at + Also at, as before this change). Pure and small: read by Today,
// the calendar and the Habits page.
import { habitGoal } from './habits'
import { MAX_REMIND_ALSO, remindAlsoOf, remindTimeOf } from './habitReminders'
import type { Reminder, Task } from './types'

export const MAX_HABIT_TIMES = 1 + MAX_REMIND_ALSO
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

/** Valid "HH:MM" times only, distinct, sorted, at most MAX_HABIT_TIMES. */
function normaliseTimes(times: readonly string[]): string[] {
  return [...new Set(times.filter((x) => HHMM.test(x)))].sort().slice(0, MAX_HABIT_TIMES)
}

/** The habit's times: its own field when set, else its reminder times (D8). */
export function habitTimesOf(task: Pick<Task, 'id' | 'due'> & { habit_times?: readonly string[] | null }, reminders: readonly Reminder[]): string[] {
  if (task.habit_times?.length) return normaliseTimes(task.habit_times)
  const own = reminders.filter((r) => r.task_id === task.id)
  return normaliseTimes([remindTimeOf(task, own), ...remindAlsoOf(task, own)].filter(Boolean))
}

/** Whether the habit's days are made of instances (D1, D3): two or more times and no daily amount. */
export function hasInstances(task: Pick<Task, 'habit_amount'>, times: readonly string[]): boolean {
  return times.length >= 2 && habitGoal(task) === 0
}
