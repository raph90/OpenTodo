// Live local data for activities (OpenSpec change activities, D6): the live
// activities with their day totals, and what each moves.
import { useMemo } from 'react'
import { addDaysISO } from '../../../lib/dates'
import { dayTotals, isListedActivity, isOpenActivity, liveEffects } from '../../../lib/activities'
import { activityStatGroups, type ActivityStatGroup } from '../../../lib/activityStatGroups'
import { effectiveTallies, isPair } from '../../../lib/linkedActivities'
import { useEffectRows, useGoalRows, useHabitTallies, useMeasureRows, useStatRows } from '../../../lib/localData'
import { useLiveTasks, useTasksOfEveryWorkspace } from '../../../lib/liveTasks'
import type { Effect, Goal, HabitTally, Measure, Stat, Task } from '../../../lib/types'

const EMPTY: Task[] = []

export interface ActivitiesModel {
  activities: Task[]
  /** The listed activities and the one-offs (fork change activity-one-off): what a day's totals read. */
  logged: Task[]
  statGroups: () => ActivityStatGroup[]
  tasks: readonly Task[]
  tallies: readonly HabitTally[]
  links?: readonly Effect[]
  /** Live effects, by source activity. */
  effectsOf: (activityId: string) => Effect[]
  /** Live effects on a goal, by goal. */
  effectsOn: (kind: 'measure' | 'goal', id: string) => Effect[]
  totals: (activityId: string) => Map<string, number>
  measures: Measure[]
  goals: Goal[]
  /** Live stats an activity can move (stats D4). */
  stats: Stat[]
  today: string
  yesterday: string
}

export function useActivitiesModel(today: string): ActivitiesModel {
  const live = useLiveTasks() ?? EMPTY
  const tasks = useTasksOfEveryWorkspace() ?? live
  const raw = useHabitTallies()
  const effectRows = useEffectRows()
  const measureRows = useMeasureRows()
  const goalRows = useGoalRows()
  const statRows = useStatRows()
  return useMemo(() => {
    const links = effectRows.filter(isPair)
    const tallies = effectiveTallies(tasks, links, raw)
    const logged = tasks.filter(isOpenActivity).sort((a, b) => a.position - b.position || a.title.localeCompare(b.title))
    const activities = logged.filter(isListedActivity)
    const stats = statRows.filter((s) => !s.deleted_at && s.kind === 'effort').sort((a, b) => a.position - b.position || a.title.localeCompare(b.title))
    const liveStat = new Set(stats.map((s) => s.id))
    // An effect on a deleted stat is hidden until the stat is restored (stats D1).
    const effects = liveEffects(effectRows, new Map(tasks.map((x) => [x.id, x]))).filter((e) => e.target_kind !== 'stat' || liveStat.has(e.target_id))
    const totalsCache = new Map<string, Map<string, number>>()
    return {
      activities, logged, tasks, tallies, links, today, yesterday: addDaysISO(today, -1),
      statGroups: () => activityStatGroups(activities, statRows, effectRows, measureRows),
      effectsOf: (id) => effects.filter((e) => e.source_id === id),
      effectsOn: (kind, id) => effects.filter((e) => e.target_kind === kind && e.target_id === id),
      totals: (id) => {
        let m = totalsCache.get(id)
        if (!m) totalsCache.set(id, (m = dayTotals(id, tallies)))
        return m
      },
      // Deleted ones too, so an effect on one reads Deleted; pickers filter them.
      measures: measureRows,
      goals: goalRows,
      stats,
    }
  }, [tasks, raw, effectRows, measureRows, goalRows, today, statRows])
}
