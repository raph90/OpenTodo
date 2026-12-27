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
