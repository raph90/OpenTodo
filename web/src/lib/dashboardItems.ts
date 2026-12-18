import { isOpenActivity } from './activities'
import { db } from './db'
import type { View } from './types'
import { Partition, readWorkspaceState } from './workspaces'

export const dashboardKinds = ['stat', 'goal', 'measure', 'project', 'activity'] as const
export type DashboardKind = typeof dashboardKinds[number]

export function dashboardRef(ref: string): { kind: DashboardKind; id: string } | null {
  const at = ref.indexOf(':')
  const kind = dashboardKinds.find((k) => k === ref.slice(0, at))
  return at > 0 && kind && at < ref.length - 1 ? { kind, id: ref.slice(at + 1) } : null
}

export async function itemAvailable(kind: DashboardKind, id: string, dashboard: View): Promise<boolean> {
  if (kind === 'project') {
    const [projects, state] = await Promise.all([db.projects.toArray(), readWorkspaceState()])
    const p = projects.find((row) => row.id === id)
    const partition = new Partition(state.defaultId, state.list.map((w) => w.id), projects)
    return !!p && !p.archived && !p.deleted_at && partition.project(id) === partition.own(dashboard.workspace_id)
  }
  if (kind === 'activity') {
    const task = await db.tasks.get(id)
    return !!task && isOpenActivity(task)
  }
  const row = await ({ stat: db.stats, goal: db.goals, measure: db.measures }[kind]).get(id)
  return !!row && !row.deleted_at
}
