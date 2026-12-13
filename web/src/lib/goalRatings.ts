import type { GoalEvalContext } from './goals'
import { completedHabitDates, habitRowsOf } from './habits'
import { lineageOf } from './lineage'
import type { GoalMetricEntry, Task } from './types'

export interface DailyRating {
  date: string
  base: number
  manual: number[]
  adjustments: { title: string; points: number }[]
  value: number
}

/** A resumed habit still owns its original rule. */
export function ratingRoot(habit: Task, tasks: readonly Task[]): string {
  return habit.split_from ? lineageOf(habit, tasks)[0].task.id : habit.id
}

/** Read-only projection. Only a manual entry or full completion creates a day.
 * Rebuilding from synced records makes retries, edits and undo idempotent. */
export function goalRatings(ctx: GoalEvalContext, today: string, allTasks = ctx.tasks) {
  const ratings = new Map<string, DailyRating[]>()
  const goals = ctx.goals.filter((g) => !g.deleted_at && g.metric_kind === 'daily_rating')
  if (!goals.length) return { entries: ctx.entries, ratings }
  const ids = new Set(goals.map((g) => g.id))
  const entries = ctx.entries.filter((e) => !ids.has(e.goal_id))
  const rows = habitRowsOf(allTasks)
  const dates = new Map<string, string[]>()
  for (const goal of goals) {
    const days = new Map<string, DailyRating>()
    const day = (date: string) => {
      const row: DailyRating = days.get(date) ?? { date, base: goal.metric_start ?? 5, manual: [], adjustments: [], value: 0 }
      days.set(date, row)
      return row
    }
    const active = (date: string) => date <= today && (!goal.start_date || date >= goal.start_date) && (!goal.target_date || date <= goal.target_date)
    for (const e of ctx.entries) {
      if (e.goal_id === goal.id && !e.deleted_at && e.date && active(e.date)) day(e.date).manual.push(e.value)
    }
    const counted = new Set<string>()
    for (const link of ctx.links) {
      if (link.deleted_at || link.goal_id !== goal.id || link.target_kind !== 'habit_points') continue
      const habit = allTasks.find((h) => h.id === link.target_id && h.habit && !h.deleted_at)
      if (!habit) continue
      const root = ratingRoot(habit, allTasks)
      if (counted.has(root)) continue
      counted.add(root)
      const records = rows(habit)
      const current = lineageOf(habit, records).at(-1)!.task
      const done = dates.get(root) ?? completedHabitDates(current, records, ctx.habitOpts)
      dates.set(root, done)
      for (const date of done) if (active(date)) day(date).adjustments.push({ title: current.title, points: link.weight })
    }
    for (const row of days.values()) {
      if (row.manual.length) row.base = row.manual.reduce((sum, n) => sum + n, 0) / row.manual.length
      const value = row.adjustments.reduce((sum, a) => sum + a.points, row.base)
      row.value = Math.max(0, Math.min(10, value))
      const entry: GoalMetricEntry = {
        id: `rating:${goal.id}:${row.date}`, goal_id: goal.id, date: row.date, value: row.value,
        note: '', position: 0, created_at: 0, deleted_at: null, _clock: {},
      }
      entries.push(entry)
    }
    ratings.set(goal.id, [...days.values()].sort((a, b) => b.date.localeCompare(a.date)))
  }
  return { entries, ratings }
}
