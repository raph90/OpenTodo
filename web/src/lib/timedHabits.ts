// A habit with several times sits in the part of each (part-from-time): the part writers
// leave it alone and say so (PR 225 review).
import { db } from './db'
import { habitTimesOf } from './habitTimes'
import { hhmmOf, minutesOf } from './habitReminders'
import { t } from './i18n'
import type { Reminder, Task } from './types'

/**
 * A habit with several times is in the part of each time (part-from-time): a part choice
 * leaves it alone and says so, rather than clearing times and reminders (PR 225 review).
 */
export async function withoutTimedHabits(tasks: Task[]): Promise<{ tasks: Task[]; timed: boolean }> {
  const habits = tasks.filter((task) => task.habit)
  if (!habits.length) return { tasks, timed: false }
  const reminders = await db.reminders.where('task_id').anyOf(habits.map((task) => task.id)).toArray()
  const live = reminders.filter((r) => !r.deleted_at)
  const multi = new Set(habits.filter((task) => habitTimesOf(task, live.filter((r) => r.task_id === task.id)).length >= 2).map((task) => task.id))
  return { tasks: tasks.filter((task) => !multi.has(task.id)), timed: multi.size > 0 }
}

/** The toast when a part choice leaves such a habit alone. */
export const timesSetPart = () => t('Its times set its part of the day')

/**
 * Whether a draft habit (a template step) has several times: its own times, else its due
 * time and later relative reminders. A draft's reminders have local ids, so they are read
 * by their shape, not by the ids a saved habit's extra reminders take (PR 228 review).
 */
export function draftHasSeveralTimes(task: Pick<Task, 'habit' | 'due' | 'habit_times'>, reminders: readonly Reminder[]): boolean {
  if (!task.habit) return false
  if (task.habit_times?.length) return new Set(task.habit_times).size >= 2
  const time = task.due?.time
  if (!time) return false
  const base = minutesOf(time)
  const at = new Set<string>()
  for (const r of reminders) {
    const off = r.offset_minutes ?? 0
    if (!r.deleted_at && r.kind === 'relative' && off >= 0 && base + off < 24 * 60) at.add(hhmmOf(base + off))
  }
  return at.size >= 2
}
