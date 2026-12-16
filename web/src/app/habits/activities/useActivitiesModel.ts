// Live local data for activities (OpenSpec change activities, D6): the live
// activities with their day totals, and what each moves.
import { useMemo } from 'react'
import { addDaysISO } from '../../../lib/dates'
import { dayTotals, isOpenActivity, liveEffects } from '../../../lib/activities'
import { useEffectRows, useGoalRows, useHabitTallies, useMeasureRows } from '../../../lib/localData'
import { useLiveTasks, useTasksOfEveryWorkspace } from '../../../lib/liveTasks'
import type { Effect, Goal, HabitTally, Measure, Task } from '../../../lib/types'

const EMPTY: Task[] = []

export interface ActivitiesModel {
  activities: Task[]
  tasks: readonly Task[]
  tallies: readonly HabitTally[]
  /** Live effects, by source activity. */
  effectsOf: (activityId: string) => Effect[]
  /** Live effects on a goal, by goal. */
  effectsOn: (kind: 'measure' | 'goal', id: string) => Effect[]
  totals: (activityId: string) => Map<string, number>
  measures: Measure[]
  goals: Goal[]
  today: string
  yesterday: string
}

export function useActivitiesModel(today: string): ActivitiesModel {
  const live = useLiveTasks() ?? EMPTY
  const tasks = useTasksOfEveryWorkspace() ?? live
  const tallies = useHabitTallies()
  const effectRows = useEffectRows()
  const measureRows = useMeasureRows()
  const goalRows = useGoalRows()
  return useMemo(() => {
    const activities = tasks.filter(isOpenActivity).sort((a, b) => a.position - b.position || a.title.localeCompare(b.title))
    const effects = liveEffects(effectRows, new Map(tasks.map((x) => [x.id, x])))
    const totalsCache = new Map<string, Map<string, number>>()
    return {
      activities, tasks, tallies, today, yesterday: addDaysISO(today, -1),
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
    }
  }, [tasks, tallies, effectRows, measureRows, goalRows, today])
}
