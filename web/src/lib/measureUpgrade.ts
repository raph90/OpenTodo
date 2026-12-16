// The upgrade of goals that kept their own entries (OpenSpec change measures,
// D3): each gets a measure made from them, with an id derived from the goal's,
// so devices doing it offline write the same ids and converge on one measure.
// Idempotent: a goal with metric_measure_id is left alone.
import { statIdOf } from './measures'
import { db } from './db'
import { DURATION_UNIT } from './goals'
import { nameId } from './ids'
import { resettable } from './moduleState'
import { mutateMany, type Change } from './ops'
import type { Goal, GoalMetricEntry } from './types'

const ENTRY_KINDS: ReadonlySet<string> = new Set(['total', 'latest', 'milestone', 'average', 'running_average', 'daily_rating'])

/** The id of the measure made from a goal's entries. */
export function measureIdOfGoal(goalId: string): string {
  return nameId('measure-of', goalId)
}

/** Whether a goal still reads its own entries and needs a measure. */
export function needsMeasure(goal: Goal): boolean {
  return !goal.deleted_at && !goal.metric_measure_id && ENTRY_KINDS.has(goal.metric_kind) && goal.metric_source !== 'habit' && goal.metric_source !== 'activities'
}

/** Whether the device has goals to upgrade or entries to tag. */
export function needsUpgrade(goals: readonly Goal[], entries: readonly GoalMetricEntry[]): boolean {
  if (goals.some(needsMeasure)) return true
  const measured = new Set(goals.filter((g) => g.metric_measure_id && !g.metric_measure_id.startsWith('habit:') && !statIdOf(g.metric_measure_id)).map((g) => g.id))
  return entries.some((e) => !e.measure_id && measured.has(e.goal_id))
}

function placesOf(values: readonly number[]): number {
  let places = 0
  for (const v of values) {
    const frac = String(v).split('.')[1]
    if (frac) places = Math.max(places, Math.min(3, frac.length))
  }
  return places
}

/** The ops that give each goal still reading its own entries a measure, and those entries to it. */
export function planMeasureUpgrade(goals: readonly Goal[], entries: readonly GoalMetricEntry[]): Change[] {
  const changes: Change[] = []
  for (const goal of goals) {
    // Entries logged without a measure after the goal got one: tag them.
    if (goal.metric_measure_id && !goal.metric_measure_id.startsWith('habit:') && !statIdOf(goal.metric_measure_id)) {
      for (const e of entries) {
        if (e.goal_id === goal.id && !e.measure_id) changes.push({ entity: 'goal_metric_entry', entityId: e.id, patch: { measure_id: goal.metric_measure_id } })
      }
    }
    if (!needsMeasure(goal)) continue
    const id = measureIdOfGoal(goal.id)
    const own = entries.filter((e) => e.goal_id === goal.id && !e.measure_id)
    const duration = goal.metric_unit === DURATION_UNIT
    const down = goal.metric_direction === 'below' ||
      ((goal.metric_kind === 'latest' || goal.metric_kind === 'milestone' || (goal.metric_kind === 'average' && !goal.metric_group)) &&
        (goal.metric_target ?? 0) < (goal.metric_start ?? 0))
    changes.push({
      entity: 'measure',
      entityId: id,
      patch: {
        title: goal.title,
        unit: duration ? '' : goal.metric_unit,
        icon: goal.icon,
        direction: down ? 'down' : 'up',
        kind: goal.metric_kind === 'total' ? 'counted' : 'read',
        format: duration ? 'duration' : 'number',
        places: duration ? 0 : placesOf(own.filter((e) => !e.deleted_at).map((e) => e.value)),
        created_at: goal.created_at,
        deleted_at: null,
      },
    })
    for (const e of own) changes.push({ entity: 'goal_metric_entry', entityId: e.id, patch: { measure_id: id } })
    changes.push({ entity: 'goal', entityId: goal.id, patch: { metric_measure_id: id } })
  }
  return changes
}

/** When a goal's upgrade writes are stamped: just after the goal's creation op. */
export function upgradeStamp(goal: Pick<Goal, 'created_at' | '_clock'>): number {
  return Math.max(goal._clock?.created_at?.ts ?? goal.created_at, 0) + 1
}

let running: Promise<void> | null = null
resettable('measureUpgrade', () => { running = null })

/** Upgrade the device's goals once their rows are loaded; a second call while one runs waits for it. */
export function upgradeGoalMeasures(): Promise<void> {
  running ??= (async () => {
    const [goals, entries] = await Promise.all([db.goals.toArray(), db.goalMetricEntries.toArray()])
    // A goal's measure and its link are stamped just after the goal was created, the
    // same on every device: an offline device upgrading later never overrides an edit
    // or delete made since. Tagging entries is plain (a newer entry's own write).
    for (const goal of goals) {
      const changes = planMeasureUpgrade([goal], entries)
      const tags = changes.filter((c) => c.entity === 'goal_metric_entry')
      const made = changes.filter((c) => c.entity !== 'goal_metric_entry')
      if (made.length) await mutateMany(made, { stampAt: upgradeStamp(goal) })
      if (tags.length) await mutateMany(tags)
    }
  })().finally(() => { running = null })
  return running
}
