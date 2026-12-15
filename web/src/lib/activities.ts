// Activities (OpenSpec change activities): habits logged whenever they happen,
// with no schedule, streak or reminders, and what logging one moves.
import type { Effect, Task } from './types'

type ActivityLike = Pick<Task, 'habit'> & { habit_activity?: boolean }

/**
 * An activity (D1). The one predicate that keeps activities out of every habit
 * view: they all read isOpenHabit, which leaves activities out.
 */
export function isActivity(task: ActivityLike): boolean {
  return !!task.habit && !!task.habit_activity
}

/** A live activity, as the Activities tab and the chip row list them. */
export function isOpenActivity(task: ActivityLike & Pick<Task, 'completed_at' | 'deleted_at' | 'series_id'>): boolean {
  return isActivity(task) && !task.completed_at && !task.deleted_at && !task.series_id
}

/**
 * The effects that count (D3): not deleted, from a live activity. An effect of
 * a trashed activity is hidden, and comes back when the activity is restored.
 */
export function liveEffects(effects: readonly Effect[], tasks: ReadonlyMap<string, Task>): Effect[] {
  return effects
    .filter((e) => !e.deleted_at && e.source_kind === 'activity' && e.amount !== 0)
    .filter((e) => {
      const source = tasks.get(e.source_id)
      return !!source && isOpenActivity(source)
    })
    .sort((a, b) => a.position - b.position || a.created_at - b.created_at || (a.id < b.id ? -1 : 1))
}
