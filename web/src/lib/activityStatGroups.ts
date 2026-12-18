import { readOf } from './statLevel'
import type { Effect, Measure, Stat, Task } from './types'

export interface ActivityStatGroup {
  stat: Stat | null
  activities: Task[]
}

export function activityStatGroups(activities: readonly Task[], stats: readonly Stat[], effects: readonly Effect[], measures: readonly Measure[]): ActivityStatGroup[] {
  const measureKinds = new Map(measures.filter((m) => !m.deleted_at).map((m) => [m.id, m.kind]))
  const groups = new Map(stats.filter((s) => !s.deleted_at).sort((a, b) => a.position - b.position || a.title.localeCompare(b.title))
    .map((stat) => [stat.id, { stat, activities: [] as Task[] }]))
  const targets = new Map<string, Set<string>>()
  for (const e of effects) {
    if (e.deleted_at || e.source_kind !== 'activity' || e.target_kind !== 'stat') continue
    const stat = groups.get(e.target_id)?.stat
    if (!stat) continue
    const counts = stat.kind === 'effort' && !e.holds && !e.trigger && e.amount !== 0
    const holds = stat.kind === 'measured' && e.holds && readOf(stat, measureKinds.get(stat.measure_id ?? '') ?? null) === 'estimate'
    if (!counts && !holds) continue
    const ids = targets.get(e.source_id) ?? new Set<string>()
    ids.add(e.target_id)
    targets.set(e.source_id, ids)
  }
  const other: ActivityStatGroup = { stat: null, activities: [] }
  for (const activity of activities) {
    const ids = targets.get(activity.id)
    if (ids) for (const id of ids) groups.get(id)!.activities.push(activity)
    else other.activities.push(activity)
  }
  return [...groups.values(), other].filter((g) => g.activities.length > 0)
}
