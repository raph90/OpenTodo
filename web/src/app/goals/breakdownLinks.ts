// Where each item of a goal's Breakdown opens (goal-breakdown-links): a sub-goal its goal
// page, a habit its habit page, a project or label its list, a task its panel, and the
// goal's number the measure, stat, habit or activities it reads. A number entered on the
// goal itself has nowhere else to go: its history is on this page.
import type { AverageSettings } from '../../lib/goalAverage'
import type { GoalItemScore } from '../../lib/goals'
import { parseHabitRef } from '../../lib/habitNumbers'
import { statIdOf } from '../../lib/measures'
import type { Goal } from '../../lib/types'
import type { PartitionedKind } from '../../lib/workspaces'
import { act } from '../actionError'
import { openTaskPanel } from '../panel'
import { navigate, type Route } from '../router'
import { followEntity } from '../workspaceNav'

// What lives in a workspace opens there: the app switches to it first (PR 205 review).
const follow = (kind: PartitionedKind, id: string, route: Route) => () => act(followEntity(kind, id).then(() => navigate(route)))

export function breakdownAction(item: GoalItemScore, goal: Goal, average: AverageSettings | null, isMeasure: (id: string) => boolean): (() => void) | null {
  const to = item.target
  switch (item.kind) {
    case 'subgoal': return () => navigate({ view: 'goals', id: item.id })
    case 'habit': return to ? follow('task', to, { view: 'habits', id: to }) : null
    case 'project': return to ? follow('project', to, { view: 'project', id: to }) : null
    case 'label': return to ? follow('label', to, { view: 'label', id: to }) : null
    case 'task': return to ? () => act(followEntity('task', to, { panel: true }).then(() => openTaskPanel(to))) : null
    case 'metric': {
      if (average?.source === 'activities') return () => navigate({ view: 'habits', tab: 'activities' })
      const habit = average?.source === 'habit' ? average.habitId : null
      if (habit) return follow('task', habit, { view: 'habits', id: habit })
      const ref = goal.metric_measure_id
      const stat = statIdOf(ref)
      if (stat) return () => navigate({ view: 'goals', tab: 'stats', stat })
      const number = parseHabitRef(ref)
      if (number) return follow('task', number.seriesId, { view: 'habits', id: number.seriesId })
      if (ref && isMeasure(ref)) return () => navigate({ view: 'goals', tab: 'measures', measure: ref })
      return null
    }
  }
}
