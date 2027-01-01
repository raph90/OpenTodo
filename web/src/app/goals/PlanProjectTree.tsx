// Add to plan's project source (goal-plan-project-tree): the project's own tasks, then each
// sub-project under it with its tasks, at every depth, each folding on its own. Folds are
// kept on this device. While the find field has text, only the branches with a match show,
// unfolded.
import type { ReactNode } from 'react'
import { createPersistedStore } from '../../lib/deviceStorage'
import { buildProjectTree } from '../../lib/projects'
import type { TreeNode } from '../../lib/tree'
import type { Project } from '../../lib/types'
import { Icon } from '../../ui'
import type { SourceRow } from './GoalPlan'

/** The sub-projects folded in Add to plan, on this device. */
const folds = createPersistedStore<readonly string[]>('planProjectFolds', 'ot.goal-plan.project-folds', {
  parse: (raw) => { try { const v = raw ? JSON.parse(raw) : []; return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [] } catch { return [] } },
  serialize: (v) => JSON.stringify(v),
})

export function PlanProjectTree({ rootId, projects, rowsOf, searching, renderRow }: {
  rootId: string
  projects: readonly Project[]
  /** A project's own plannable rows, already matched to the find field. */
  rowsOf: (projectId: string) => SourceRow[]
  searching: boolean
  renderRow: (row: SourceRow) => ReactNode
}) {
  const folded = new Set(folds.use())
  // The sidebar's hierarchy: it drops deleted and archived projects and breaks a cycle the same way.
  const root = buildProjectTree(projects).nodes.get(rootId)
  // Whether a branch holds any row, so an empty one is left out while searching.
  const held = new Map<string, boolean>()
  const holds = (n: TreeNode<Project>): boolean => {
    let v = held.get(n.id)
    if (v === undefined) held.set(n.id, v = rowsOf(n.id).length > 0 || n.children.some(holds))
    return v
  }
  const toggle = (id: string, open: boolean) => folds.set(open ? [...folded, id] : [...folded].filter((x) => x !== id))
  const branch = (n: TreeNode<Project>): ReactNode[] => {
    const out: ReactNode[] = rowsOf(n.id).map(renderRow)
    for (const c of n.children) {
      if (searching && !holds(c)) continue
      const open = searching || !folded.has(c.id)
      out.push(
        <li key={`project:${c.id}`} data-plan-subproject={c.id}>
          <button type="button" aria-expanded={open} onClick={() => toggle(c.id, open)} disabled={searching}
            className="flex min-h-8 w-full items-center gap-1 rounded-control px-1 text-start text-meta font-medium text-muted hover:bg-hover">
            <Icon name={open ? 'chevron-down' : 'chevron-right'} size="sm" className="rtl:-scale-x-100" />
            <span className="min-w-0 flex-1 truncate">{c.item.name}</span>
          </button>
          {open && <ul className="ms-4 space-y-0.5" aria-label={c.item.name}>{branch(c)}</ul>}
        </li>,
      )
    }
    return out
  }
  const items = root ? branch(root) : []
  return items.length ? <>{items}</> : null
}

/** True when the project tree lists nothing (the panel's empty state). */
export const emptyTree = (rootId: string, projects: readonly Project[], rowsOf: (id: string) => SourceRow[]): boolean => {
  const none = (n: TreeNode<Project>): boolean => !rowsOf(n.id).length && n.children.every(none)
  const root = buildProjectTree(projects).nodes.get(rootId)
  return !root || none(root)
}
