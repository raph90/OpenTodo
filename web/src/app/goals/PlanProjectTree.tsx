// Add to plan's project source (goal-plan-project-tree): the project's own tasks, then each
// sub-project under it with its tasks, at every depth, each folding on its own. Folds are
// kept on this device. While the find field has text, only the branches with a match show,
// unfolded.
import type { ReactNode } from 'react'
import { createPersistedStore } from '../../lib/deviceStorage'
import { compareByPosition } from '../../lib/ordering'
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
  const kids = new Map<string, Project[]>()
  for (const p of projects) if (p.parent_id && !p.deleted_at && !p.archived) kids.set(p.parent_id, [...(kids.get(p.parent_id) ?? []), p])
  for (const list of kids.values()) list.sort(compareByPosition)
  // Whether a branch holds any row, so an empty one is left out while searching.
  const held = new Map<string, boolean>()
  const holds = (id: string, seen = new Set<string>()): boolean => {
    if (held.has(id)) return held.get(id)!
    if (seen.has(id)) return false
    seen.add(id)
    const v = rowsOf(id).length > 0 || (kids.get(id) ?? []).some((c) => holds(c.id, seen))
    held.set(id, v)
    return v
  }
  const toggle = (id: string, open: boolean) => folds.set(open ? [...folded, id] : [...folded].filter((x) => x !== id))
  const branch = (id: string, seen: Set<string>): ReactNode[] => {
    if (seen.has(id)) return []
    const inner = new Set(seen).add(id)
    const out: ReactNode[] = rowsOf(id).map(renderRow)
    for (const c of kids.get(id) ?? []) {
      if (searching && !holds(c.id)) continue
      const open = searching || !folded.has(c.id)
      out.push(
        <li key={`project:${c.id}`} data-plan-subproject={c.id}>
          <button type="button" aria-expanded={open} onClick={() => toggle(c.id, open)} disabled={searching}
            className="flex min-h-8 w-full items-center gap-1 rounded-control px-1 text-start text-meta font-medium text-muted hover:bg-hover">
            <Icon name={open ? 'chevron-down' : 'chevron-right'} size="sm" className="rtl:-scale-x-100" />
            <span className="min-w-0 flex-1 truncate">{c.name}</span>
          </button>
          {open && <ul className="ms-4 space-y-0.5" aria-label={c.name}>{branch(c.id, inner)}</ul>}
        </li>,
      )
    }
    return out
  }
  const items = branch(rootId, new Set())
  return items.length ? <>{items}</> : null
}

/** True when the project tree lists nothing (the panel's empty state). */
export const emptyTree = (rootId: string, projects: readonly Project[], rowsOf: (id: string) => SourceRow[]): boolean => {
  const stack = [rootId]
  const seen = new Set<string>()
  while (stack.length) {
    const id = stack.pop()!
    if (seen.has(id)) continue
    seen.add(id)
    if (rowsOf(id).length) return false
    for (const p of projects) if (p.parent_id === id && !p.deleted_at && !p.archived) stack.push(p.id)
  }
  return true
}
