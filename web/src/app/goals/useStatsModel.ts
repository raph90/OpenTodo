// Live stats (OpenSpec change stats, D4): each live stat's levels and summary
// over the period, worked out on the device from the Goals model's data, offline.
import { useMemo } from 'react'
import { logicalDay } from '../../lib/dates'
import { useStatRows } from '../../lib/localData'
import { measureReadings } from '../../lib/measures'
import { dailyPoints, statEffects, statLevels, statPoints, statSummary, type StatData, type StatLevel, type StatPart, type StatSummary } from '../../lib/statLevel'
import type { Effect, GoalMetricEntry, Stat } from '../../lib/types'
import type { useGoalsModel } from './useGoalsModel'

export interface StatView {
  stat: Stat
  levels: StatLevel[]
  parts: Map<string, StatPart[]>
  summary: StatSummary
  effects: Effect[]
}

const dayOf = (ms: number) => logicalDay(ms)

export function useStatsModel(model: ReturnType<typeof useGoalsModel>, today: string, weeks: number) {
  const rows = useStatRows()
  const stats = useMemo(() => rows.filter((s) => !s.deleted_at).sort((a, b) => a.position - b.position || a.title.localeCompare(b.title)), [rows])
  const data = useMemo<StatData>(() => {
    const readings = new Map<string, GoalMetricEntry[]>()
    for (const m of model.measures) if (!m.deleted_at) readings.set(m.id, measureReadings(m.id, model.goals, model.rawEntries))
    return {
      tasks: model.ctx.allTasks ?? model.ctx.tasks, tallies: model.ctx.habitOpts?.tallies ? [...model.ctx.habitOpts.tallies] : [],
      habitOpts: model.ctx.habitOpts, projects: model.ctx.projects, labels: model.ctx.labels, measures: model.measures, readings, dayOf,
    }
  }, [model.measures, model.goals, model.rawEntries, model.ctx])
  const views = useMemo(() => stats.map((stat): StatView => {
    // A stat starts on the day it was made (M4).
    const from = stat.created_at ? logicalDay(stat.created_at) : today
    const parts = statPoints(stat.id, model.effects, data, from, today)
    const levels = statLevels(stat, from, today, dailyPoints(parts))
    return { stat, levels, parts, summary: statSummary(stat, levels, parts, weeks, today), effects: statEffects(stat.id, model.effects, data) }
  }), [stats, model.effects, data, today, weeks])
  return { stats: views }
}
