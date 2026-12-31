import type { Goal, GoalLink } from './types'

export interface GoalEdge {
  parentId: string
  childId: string
  weight: number
  contributes: boolean
  legacy: boolean
}

export const byGoalLinkId = (a: { id: string }, b: { id: string }) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0

export function goalRelationships(goals: readonly Goal[], links: readonly GoalLink[]) {
  const live = new Map(goals.filter((g) => !g.deleted_at).map((g) => [g.id, g]))
  const children = new Map<string, Map<string, GoalEdge>>()
  const parents = new Map<string, string[]>()
  const edges: GoalEdge[] = []
  const blocked: GoalEdge[] = []
  const contributing = new Set<string>()
  const wouldCycle = (parentId: string, childId: string) => {
    const pending = [childId]
    const seen = new Set<string>()
    while (pending.length) {
      const id = pending.pop()!
      if (id === parentId) return true
      if (seen.has(id)) continue
      seen.add(id)
      for (const child of children.get(id)?.keys() ?? []) pending.push(child)
    }
    return false
  }
  const add = (edge: GoalEdge) => {
    const { parentId, childId } = edge
    if (!live.has(parentId) || !live.has(childId)) return
    const siblings = children.get(parentId) ?? new Map<string, GoalEdge>()
    if (siblings.has(childId)) return
    if (wouldCycle(parentId, childId)) {
      blocked.push(edge)
      return
    }
    siblings.set(childId, edge)
    children.set(parentId, siblings)
    const above = parents.get(childId) ?? []
    above.push(parentId)
    parents.set(childId, above)
    edges.push(edge)
    if (edge.contributes) contributing.add(childId)
  }
  // Keep legacy membership first. Weight-only rows can outlive a former parent.
  const active = links.filter((l) => !l.deleted_at && (l.target_kind === 'subgoal' || l.target_kind === 'goal')).sort(byGoalLinkId)
  const weights = new Map<string, number>()
  for (const l of active) {
    if (l.target_kind === 'subgoal' && live.get(l.target_id)?.parent_id === l.goal_id) weights.set(l.target_id, l.weight > 0 ? l.weight : 1)
  }
  for (const g of [...live.values()].sort(byGoalLinkId)) {
    if (g.parent_id) add({ parentId: g.parent_id, childId: g.id, weight: weights.get(g.id) ?? 1, contributes: g.counts_towards_parent, legacy: true })
  }
  for (const l of active) {
    if (l.target_kind === 'goal') add({ parentId: l.goal_id, childId: l.target_id, weight: l.weight > 0 ? l.weight : 1, contributes: l.contributes !== false, legacy: false })
  }
  return { edges, blocked, wouldCycle, children, parents, contributing }
}
