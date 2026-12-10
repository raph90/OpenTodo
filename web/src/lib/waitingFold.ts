// Collapse waiting steps (fork: hide-dependents): with the page's choice on, a group keeps its
// available rows and folds the top-level rows that wait, with their subtasks, under one row:
// steps waiting in sequence ("After X") and tasks blocked by an open task, counted apart.
// Pure; the list's rows are the folded ones, so the keyboard and drags skip what is folded.
import type { ListGroup, ListRow } from './listGroups'

export interface WaitingFold {
  /** Steps waiting in sequence that are folded (or would be, while open). */
  steps: number
  /** Tasks blocked by an open task. */
  blocked: number
  /** Opened in place on this device. */
  open: boolean
  /** The key of its open state: the page's and the group's (the group's alone without a page). */
  key: string
}

export function foldWaiting(groups: ListGroup[], o: { waits: (id: string) => boolean; blocked: (id: string) => boolean; open: (key: string) => boolean; page?: string }): ListGroup[] {
  return groups.map((g) => {
    let steps = 0
    let blocked = 0
    let folding = false
    const kept: ListRow[] = []
    for (const r of g.rows) {
      // A top-level row decides for itself and the subtasks drawn under it.
      if (r.depth === 0) {
        const live = !r.contextual && !r.task.completed_at
        const block = live && o.blocked(r.task.id)
        const wait = live && !block && o.waits(r.task.id)
        folding = block || wait
        if (block) blocked++
        if (wait) steps++
      }
      if (!folding) kept.push(r)
    }
    if (!steps && !blocked) return g
    const key = o.page ? `${o.page}:${g.key}` : g.key
    const open = o.open(key)
    return { ...g, rows: open ? g.rows : kept, waitingFold: { steps, blocked, open, key } }
  })
}
