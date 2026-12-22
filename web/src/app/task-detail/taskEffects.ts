// What completing a task moves (fork: task-effects): the activity it counts as and the
// stats it moves by points. Effects are kept on the series a repeating task's occurrence
// belongs to, as completing and the stats read them.
import type { Effect, Task } from '../../lib/types'

/** The id an effect of `task` has as its source. */
export const effectSource = (task: Pick<Task, 'id' | 'series_id'>): string => task.series_id ?? task.id

/** The live link of `task` to an activity, if any. */
export function activityLinkOf(task: Pick<Task, 'id' | 'series_id'>, effects: readonly Effect[]): Effect | undefined {
  const source = effectSource(task)
  return effects.find((e) => !e.deleted_at && e.source_kind === 'task' && e.source_id === source && e.target_kind === 'activity')
}

/** The live effects of `task` on stats, in the order they were added. */
export function statEffectsOf(task: Pick<Task, 'id' | 'series_id'>, effects: readonly Effect[]): Effect[] {
  const source = effectSource(task)
  return effects.filter((e) => !e.deleted_at && !e.holds && e.source_kind === 'task' && e.source_id === source && e.target_kind === 'stat')
    .sort((a, b) => a.position - b.position)
}

/** Points as the line shows them: "+5", "−3". */
export const pointsText = (n: number): string => (n > 0 ? `+${n}` : `−${Math.abs(n)}`)
