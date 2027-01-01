// Where a stat Breakdown's source opens (stat-breakdown-logs): an activity or habit its
// page, a project or label its list, a task its panel, a measure its page. What lives in a
// workspace opens there, as the goal Breakdown's items do.
import { parseHabitRef } from '../../lib/habitNumbers'
import { statIdOf } from '../../lib/measures'
import { act } from '../actionError'
import { openTaskPanel } from '../panel'
import { navigate, type Route } from '../router'
import { followEntity } from '../workspaceNav'
import type { PartitionedKind } from '../../lib/workspaces'

const follow = (kind: PartitionedKind, id: string, route: Route) => () => act(followEntity(kind, id).then(() => navigate(route)))

export function sourceAction(kind: string, id: string): (() => void) | null {
  if (!id) return null
  switch (kind) {
    case 'activity': return follow('task', id, { view: 'habits', tab: 'activities', activity: id })
    case 'habit': return follow('task', id, { view: 'habits', id })
    case 'project': return follow('project', id, { view: 'project', id })
    case 'label': return follow('label', id, { view: 'label', id })
    case 'task': return () => act(followEntity('task', id, { panel: true }).then(() => openTaskPanel(id)))
    case 'measure': {
      // A measured stat reads a measure, a habit's number or another stat.
      const number = parseHabitRef(id)
      if (number) return follow('task', number.seriesId, { view: 'habits', id: number.seriesId })
      const stat = statIdOf(id)
      if (stat) return () => navigate({ view: 'goals', tab: 'stats', stat })
      return () => navigate({ view: 'goals', tab: 'measures', measure: id })
    }
    default: return null
  }
}
