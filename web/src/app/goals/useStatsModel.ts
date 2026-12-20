// Live stats (OpenSpec change stats, D4): each live stat's levels and summary
// over the period, worked out on the device from the Goals model's data, offline.
import { useMemo } from 'react'
import { logicalDay } from '../../lib/dates'
import { useStatRows } from '../../lib/localData'
import { measureReadings, statIdOf } from '../../lib/measures'
import { statSets, type StatData } from '../../lib/statLevel'
import { statViews } from '../../lib/statViews'
export type { StatView } from '../../lib/statViews'
import type { GoalMetricEntry, Measure, Goal, Effect } from '../../lib/types'

const dayOf = (ms: number) => logicalDay(ms)

type Inputs = Pick<StatData, 'tasks' | 'tallies' | 'habitOpts' | 'projects' | 'labels'> & {
  goals: readonly Goal[]
  measures: readonly Measure[]
  rawEntries: readonly GoalMetricEntry[]
  effects: readonly Effect[]
}

export function useStatsModel(inputs: Inputs, today: string, weeks?: number) {
  const rows = useStatRows()
  const { tasks, tallies, habitOpts, projects, labels, goals, measures, rawEntries, effects } = inputs
  const views = useMemo(() => {
    // Trackers and the sidebar only need levels when a goal actually reads a stat.
    if (!weeks && !goals.some((g) => !g.deleted_at && statIdOf(g.metric_measure_id))) return []
    const readings = new Map<string, GoalMetricEntry[]>()
    for (const m of measures) if (!m.deleted_at) readings.set(m.id, measureReadings(m.id, goals, rawEntries))
    const data = { tasks, tallies, habitOpts, projects, labels, measures, readings, dayOf, sets: statSets(rawEntries) }
    return statViews(rows, effects, data, today, weeks ?? 4)
  }, [tasks, tallies, habitOpts, projects, labels, goals, measures, rawEntries, effects, rows, today, weeks])
  return { rows, views }
}
