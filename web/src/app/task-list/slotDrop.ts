// Drags onto, within and out of a calendar slot's rows in Today and Upcoming (fork:
// today-slot-rows D5). Resolved before the list's own day and group drops: a drop on the slot
// row joins the slot at its end, a drop between its rows places the task there (moving it
// when it is the slot's already), and a slot's task dropped anywhere else leaves the slot,
// keeping its date. Each is one slot batch with Undo.
import type { ListGroup, ListRow } from '../../lib/listGroups'
import { db } from '../../lib/db'
import { placeTaskInSlot, takeOutOfSlot } from '../../lib/slots'
import type { Task } from '../../lib/types'
import { runSlot } from '../calendar/slotActions'
import { zoneUnder, type DropAt } from '../listDrop'
import type { DragSource, TodayListDrop } from './useListDrag'

export type SlotDrop = { slot: string; before: string | null } | { leave: string }

export const isSlotDrop = (d: object): d is SlotDrop => 'slot' in d || 'leave' in d

/** Which half of row `id` the pointer is over. */
export type ZoneOf = (id: string) => 'before' | 'after' | null

/** The slot drop for a drag of `task` over `target`, or null when the list's own drop applies. */
export function slotDrop(groups: readonly ListGroup[], task: Task, target: string | null, zoneOf: ZoneOf): { indicator?: DropAt; drop: SlotDrop } | null {
  if (!target || task.completed_at) return null
  const own = groups.flatMap((g) => g.rows).find((r) => r.task.id === task.id && r.depth === 0)?.slot
  if (target.startsWith('slot:')) return { drop: { slot: target.slice('slot:'.length), before: null } }
  const id = target.startsWith('task:') ? target.slice('task:'.length) : null
  const at = id ? placeIn(groups, id) : null
  if (at && at.anchor.task.id !== task.id) {
    const zone = at.i === at.root ? zoneOf(id!) : 'after'
    if (zone === 'before' || zone === 'after') {
      const before = zone === 'before' ? at.anchor.task.id : at.rows.slice(at.end + 1).find((r) => r.depth === 0 && r.slot === at.slot)?.task.id ?? null
      return { indicator: { id: zone === 'before' ? at.anchor.task.id : at.rows[at.end].task.id, zone }, drop: { slot: at.slot, before } }
    }
  }
  if (at && at.anchor.task.id === task.id) return null
  return own ? { drop: { leave: own } } : null
}

/** Row `id` in a slot: its group's rows, its top-level row (`root`, the anchor) and the end of that row's subtree. */
function placeIn(groups: readonly ListGroup[], id: string): { rows: ListRow[]; i: number; root: number; end: number; anchor: ListRow; slot: string } | null {
  for (const g of groups) {
    const i = g.rows.findIndex((r) => r.task.id === id)
    if (i < 0) continue
    if (!g.rows[i].slot) return null
    let root = i
    while (root > 0 && g.rows[root].depth > 0) root--
    let end = root
    while (end + 1 < g.rows.length && g.rows[end + 1].depth > 0) end++
    return { rows: g.rows, i, root, end, anchor: g.rows[root], slot: g.rows[i].slot! }
  }
  return null
}

/** Writes a slot drop as one slot batch with Undo; the task's id when it changed anything. */
export async function applySlotDrop(taskId: string, drop: SlotDrop): Promise<string | undefined> {
  if ('leave' in drop) {
    const slot = await db.slots.get(drop.leave)
    return slot && (await runSlot(takeOutOfSlot(slot, taskId))) ? taskId : undefined
  }
  return (await runSlot(placeTaskInSlot(drop.slot, taskId, drop.before))) ? taskId : undefined
}

type TodayDrops = NonNullable<DragSource['today']>
type BaseDrops = { resolve: (...a: Parameters<TodayDrops['resolve']>) => { indicator?: DropAt; group?: string; drop: TodayListDrop } | null; move: (id: string, drop: TodayListDrop) => Promise<string | undefined> }

/** Today's or Upcoming's drop with the slot drops in front (D5): a slot drop first, else the list's own. */
export function withSlotDrops<B extends BaseDrops>(base: B | undefined, groups: () => readonly ListGroup[]): (Omit<B, 'resolve' | 'move'> & TodayDrops) | undefined {
  if (!base) return undefined
  return {
    ...base,
    resolve: (task, target, y, gesture, x) => {
      // Upcoming's days answer as the day: the row under the pointer is the target.
      const row = target?.startsWith('drop:day:') ? document.elementFromPoint?.(x, y)?.closest('[data-task-id]')?.getAttribute('data-task-id') : null
      const slot = slotDrop(groups(), task, row ? `task:${row}` : target, (id) => {
        const z = zoneUnder('data-task-id', id, y, false)
        return z === 'before' || z === 'after' ? z : null
      })
      if (!slot) return base.resolve(task, target, y, gesture, x)
      // Leaving keeps the list's line, so the pointer shows where the row goes.
      return 'leave' in slot.drop ? { ...base.resolve(task, target, y, gesture, x), drop: slot.drop } : slot
    },
    move: (id, drop) => (isSlotDrop(drop) ? applySlotDrop(id, drop) : base.move(id, drop)),
  }
}
