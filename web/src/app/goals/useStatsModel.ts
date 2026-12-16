// Live stats (OpenSpec change stats, D4): each live stat's levels and summary
// over the period, worked out on the device from the Goals model's data, offline.
import { useMemo } from 'react'
import { logicalDay } from '../../lib/dates'
import { useStatRows } from '../../lib/localData'
import { measureReadings } from '../../lib/measures'
import type { StatData } from '../../lib/statLevel'
import { statViews } from '../../lib/statViews'
export type { StatView } from '../../lib/statViews'
import type { GoalMetricEntry } from '../../lib/types'
import type { useGoalsModel } from './useGoalsModel'

const dayOf = (ms: number) => logicalDay(ms)

export function useStatsModel(model: ReturnType<typeof useGoalsModel>, today: string, weeks: number) {
  const rows = useStatRows()
  const data = useMemo<StatData>(() => {
    const readings = new Map<string, GoalMetricEntry[]>()
    for (const m of model.measures) if (!m.deleted_at) readings.set(m.id, measureReadings(m.id, model.goals, model.rawEntries))
    return {
      tasks: model.ctx.allTasks ?? model.ctx.tasks, tallies: model.ctx.habitOpts?.tallies ? [...model.ctx.habitOpts.tallies] : [],
      habitOpts: model.ctx.habitOpts, projects: model.ctx.projects, labels: model.ctx.labels, measures: model.measures, readings, dayOf,
    }
  }, [model.measures, model.goals, model.rawEntries, model.ctx])
  const views = useMemo(() => statViews(rows, model.effects, data, today, weeks), [rows, model.effects, data, today, weeks])
  return { stats: views }
}
