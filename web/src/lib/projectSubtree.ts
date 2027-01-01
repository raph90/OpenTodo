// A project with its sub-projects (goal-plan-linked-items): a goal linked to a project
// counts and plans the tasks of the whole tree. Pure, so the goal model can use it.
import type { GoalLink, Project } from './types'

/** A project and its live, unarchived sub-projects at every depth (goal-plan-linked-items); empty when it is gone. */
export function projectSubtree(rootId: string, projects: readonly Project[]): Set<string> {
  const live = projects.filter((p) => !p.deleted_at && !p.archived)
  const kids = new Map<string, Project[]>()
  for (const p of live) if (p.parent_id) kids.set(p.parent_id, [...(kids.get(p.parent_id) ?? []), p])
  const out = new Set<string>()
  const visit = (id: string) => {
    if (out.has(id)) return
    out.add(id)
    for (const c of kids.get(id) ?? []) visit(c.id)
  }
  if (live.some((p) => p.id === rootId)) visit(rootId)
  return out
}

/** The projects a goal is linked to, with their sub-projects, each once. */
export function linkedProjectIds(goalId: string, links: readonly Pick<GoalLink, 'goal_id' | 'target_kind' | 'target_id' | 'deleted_at'>[], projects: readonly Project[]): Set<string> {
  const out = new Set<string>()
  for (const l of links) {
    if (l.goal_id !== goalId || l.deleted_at || l.target_kind !== 'project' || !l.target_id) continue
    for (const id of projectSubtree(l.target_id, projects)) out.add(id)
  }
  return out
}
