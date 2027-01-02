// Live local data for Goals (OpenSpec change goals): reads goals, links, metric
// entries, tasks, projects and labels through lib hooks and evaluates progress offline.
import { useEffect, useMemo } from 'react'
import { useAllLabels, useAllProjects, useEffectRows, useEveryProjectRow, useGoalLinkRows, useGoalMetricEntryRows, useGoalRows, useHabitTallies, useMeasureRows, useTasksById } from '../../lib/localData'
import { activityReadings } from '../../lib/activities'
import { goalRelationships } from '../../lib/goalRelationships'
import { goalEntries, withMeasureUnits } from '../../lib/measures'
import { needsUpgrade, upgradeGoalMeasures } from '../../lib/measureUpgrade'
import { evaluateGoal, goalTasks, type GoalEvalContext, type GoalEvaluation, type GoalPeriod } from '../../lib/goals'
import { deletedProjectIds, isTaskVisible } from '../../lib/trash'
import { useLiveTasks, useTasksOfEveryWorkspace } from '../../lib/liveTasks'
import type { Goal, Task } from '../../lib/types'
import { useStatsModel } from './useStatsModel'
import { useHabitOptions } from '../habits/useHabitOptions'

const EMPTY_TASKS: Task[] = []

export function useGoalsModel(today: string, statsWeeks?: number) {
  const goalRows = useGoalRows()
  const links = useGoalLinkRows()
  const recorded = useGoalMetricEntryRows()
  const measures = useMeasureRows()
  const effects = useEffectRows()
  const tallies = useHabitTallies()
  // A goal on a measure reads in the measure's current unit and format.
  const goals = useMemo(() => withMeasureUnits(goalRows, measures), [goalRows, measures])
  // Each goal reads its measure's readings (measures D1); the scorers select them by goal_id.
  // A goal that kept its own entries gets a measure made from them (measures D3).
  const upgrade = needsUpgrade(goals, recorded)
  useEffect(() => { if (upgrade) void upgradeGoalMeasures() }, [upgrade, goals, recorded])
  const projects = useAllProjects()
  const labels = useAllLabels()
  const tasks = useLiveTasks() ?? EMPTY_TASKS
  const allTasks = useTasksOfEveryWorkspace() ?? tasks
  // A kept subtask disappears from lists when its parent is done. Its own link still counts.
  const ids = useMemo(() => links.filter((l) => !l.deleted_at && l.target_kind === 'task').map((l) => l.target_id), [links])
  const linked = useTasksById(ids)
  const seriesIds = useMemo(() => linked.flatMap((x) => x.series_id ? [x.series_id] : []), [linked])
  const parents = useTasksById(seriesIds)
  const everyProject = useEveryProjectRow()
  const directTasks = useMemo(() => {
    const gone = deletedProjectIds(everyProject)
    return goalTasks([...linked, ...parents].filter((x) => isTaskVisible(x, gone)))
  }, [linked, parents, everyProject])
  const habitOpts = useHabitOptions()
  // Counted measures add what their activities' logs move (activities D4), worked out here, never stored.
  const rawEntries = useMemo(() => {
    const extra = activityReadings(measures, effects, allTasks, tallies)
    return extra.length ? [...recorded, ...extra] : recorded
  }, [recorded, measures, effects, allTasks, tallies])
  const { rows: stats, views: statViews } = useStatsModel({
    tasks: allTasks, tallies, habitOpts, projects, labels, goals, measures, rawEntries, effects,
  }, today, statsWeeks)
  const entries = useMemo(() => {
    const statLevels = new Map(statViews.map((v) => [v.stat.id, v.levels]))
    return goalEntries(goals, rawEntries, measures, { tasks: allTasks, today, opts: habitOpts, statLevels })
  }, [goals, rawEntries, measures, allTasks, today, habitOpts, statViews])

  const relationships = useMemo(() => goalRelationships(goals, links), [goals, links])
  const ctx = useMemo<GoalEvalContext>(() => ({
    relationships,
    goals, links, entries, tasks, allTasks, directTasks, projects, labels, habitOpts, effects,
  }), [relationships, goals, links, entries, tasks, allTasks, directTasks, projects, labels, habitOpts, effects])
  const live = useMemo(() => goals.filter((g) => !g.deleted_at).sort((a, b) => a.position - b.position || a.title.localeCompare(b.title)), [goals])
  const open = useMemo(() => live.filter((g) => !g.done_at), [live])
  const completed = useMemo(() => live.filter((g) => g.done_at > 0), [live])
  const pinnedToToday = useMemo(() => open.filter((g) => g.pinned_to_today), [open])
  const habitLinked = useMemo(() => {
    const habitGoalIds = new Set(links.filter((l) => !l.deleted_at && l.target_kind === 'habit').map((l) => l.goal_id))
    return open.filter((g) => habitGoalIds.has(g.id))
  }, [open, links])

  const evaluate = (goal: Goal, period: GoalPeriod = 'whole'): GoalEvaluation => evaluateGoal(goal, ctx, period, today)

  return { stats, statViews, goals: live, open, completed, pinnedToToday, habitLinked, links, entries, rawEntries, measures, effects, ctx, evaluate }
}
