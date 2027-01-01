// The Goals screen's goal tree (fork: goals-sidebar-tree): open goals nested by relationship
// and the per-device fold state. Like projects.ts, the fold lives in the local `meta`
// table and is never synced. Unlike projects, goals start unfolded: no "initialised" flag.
import { useLiveQuery } from 'dexie-react-hooks'
import { getMeta, setMeta } from './db'
import { goalRelationships } from './goalRelationships'
import { compareByPosition } from './ordering'
import type { Goal, GoalLink } from './types'

export interface GoalNode {
  item: Goal
  children: GoalNode[]
  parents: GoalNode[]
}

export const COLLAPSED_GOALS_KEY = 'collapsedGoals'

/** Soonest target date first, then soonest start, goals without dates last, then the manual order (goal-manual-order). */
export function compareGoalDates(a: Goal, b: Goal): number {
  const by = (x: string | null, y: string | null) => (x === y ? 0 : !x ? 1 : !y ? -1 : x < y ? -1 : 1)
  return by(a.target_date, b.target_date) || by(a.start_date, b.start_date) || compareByPosition(a, b)
}

/** Share nodes, not rendered paths: a folded branch can hide exponentially many paths. */
export function buildGoalTree(goals: readonly Goal[], links: readonly GoalLink[], selected?: string, order: (a: Goal, b: Goal) => number = compareByPosition) {
  const nodes = new Map<string, GoalNode>()
  for (const item of goals) {
    if (!item.done_at && !item.deleted_at) nodes.set(item.id, { item, children: [], parents: [] })
  }
  // Resolve conflicts before hiding completed goals, just as scoring does.
  for (const { parentId, childId } of goalRelationships(goals, links).edges) {
    const parent = nodes.get(parentId), child = nodes.get(childId)
    if (!parent || !child) continue
    parent.children.push(child)
    child.parents.push(parent)
  }
  const compare = (a: GoalNode, b: GoalNode) => order(a.item, b.item)
  const roots: GoalNode[] = []
  for (const node of nodes.values()) {
    if (!node.parents.length) roots.push(node)
    node.children.sort(compare)
  }
  const revealed = new Set<string>()
  const stack = selected ? [...(nodes.get(selected)?.parents ?? [])] : []
  while (stack.length) {
    const node = stack.pop()!
    if (revealed.has(node.item.id)) continue
    revealed.add(node.item.id)
    stack.push(...node.parents)
  }
  return { roots: roots.sort(compare), revealed }
}

export async function getCollapsedGoals(): Promise<Set<string>> {
  return new Set(await getMeta<string[]>(COLLAPSED_GOALS_KEY, []))
}

export async function setCollapsedGoals(ids: Set<string>): Promise<void> {
  await setMeta(COLLAPSED_GOALS_KEY, [...ids])
}

/** Fold or unfold one goal; `force` sets the state instead of toggling. */
export async function toggleCollapsedGoal(id: string, force?: boolean): Promise<Set<string>> {
  const set = await getCollapsedGoals()
  const want = force ?? !set.has(id)
  if (want) set.add(id)
  else set.delete(id)
  await setCollapsedGoals(set)
  return set
}

/** This device's folded goals, live; undefined until the first read. */
export function useCollapsedGoals(): Set<string> | undefined {
  return useLiveQuery(() => getCollapsedGoals(), [])
}
