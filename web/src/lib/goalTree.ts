// The sidebar's goal tree (fork: goals-sidebar-tree): open goals nested by `parent_id`
// and the per-device fold state. Like projects.ts, the fold lives in the local `meta`
// table and is never synced. Unlike projects, goals start unfolded: no "initialised" flag.
import { useLiveQuery } from 'dexie-react-hooks'
import { getMeta, setMeta } from './db'
import { buildTree, type Tree, type TreeNode } from './tree'
import type { Goal } from './types'

export type GoalTree = Tree<Goal>
export type GoalNode = TreeNode<Goal>

export const COLLAPSED_GOALS_KEY = 'collapsedGoals'

/** Open goals as a forest. A subgoal whose parent is not among them (done, deleted, missing) is a root, so it never disappears. */
export function buildGoalTree(open: Goal[]): GoalTree {
  return buildTree(open)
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

export interface GoalTreeRow {
  goal: Goal
  depth: number
  /** Has open sub-goals, so it shows a fold chevron. */
  parent: boolean
  folded: boolean
}

/**
 * The rows the sidebar draws, in the order of `open` within each level. A goal whose
 * parent is not open (completed, deleted or missing) is a root; a cycle is broken where
 * it is first reached. Rows under a folded goal are left out, except that the ancestors
 * of `reveal` (the open goal page) are shown unfolded, without changing what is stored.
 */
export function goalTreeRows(open: readonly Goal[], folded: ReadonlySet<string>, reveal?: string): GoalTreeRow[] {
  const byId = new Map(open.map((g) => [g.id, g]))
  const children = new Map<string, Goal[]>()
  for (const g of open) {
    if (!g.parent_id || !byId.has(g.parent_id) || g.parent_id === g.id) continue
    const list = children.get(g.parent_id) ?? []
    list.push(g)
    children.set(g.parent_id, list)
  }
  const revealed = new Set<string>()
  for (let id = reveal ? byId.get(reveal)?.parent_id : null; id && byId.has(id) && !revealed.has(id); id = byId.get(id)?.parent_id) revealed.add(id)

  const rows: GoalTreeRow[] = []
  const seen = new Set<string>()
  const walk = (g: Goal, depth: number, shown: boolean) => {
    if (seen.has(g.id)) return
    seen.add(g.id)
    const kids = (children.get(g.id) ?? []).filter((c) => !seen.has(c.id))
    const isFolded = kids.length > 0 && folded.has(g.id) && !revealed.has(g.id)
    if (shown) rows.push({ goal: g, depth, parent: kids.length > 0, folded: isFolded })
    for (const c of kids) walk(c, depth + 1, shown && !isFolded)
  }
  for (const g of open) if (!g.parent_id || !byId.has(g.parent_id) || g.parent_id === g.id) walk(g, 0, true)
  // Goals only reachable through a cycle: shown as roots so none disappears.
  for (const g of open) if (!seen.has(g.id)) walk(g, 0, true)
  return rows
}
