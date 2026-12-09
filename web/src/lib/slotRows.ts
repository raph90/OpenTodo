// A calendar slot as one row in Today and Upcoming (fork: today-slot-rows, design D2): its
// tasks' rows gathered under it in the slot's order, the slot itself a day entry anchored
// before them. Pure; listGroups runs it last, so rows, keyboard order and drags match the screen.
import { formatTime } from './calendar'
import type { ListDisplay } from './listDisplay'
import type { ListGroup, ListRow } from './listGroups'
import type { SlotView } from './slots'
import type { Task } from './types'

/**
 * Whether Today's or Upcoming's layout follows the clock (today-timeline D1): grouped by day or
 * time of day and ordered by Due date, ascending. Any other grouping or order keeps its rows as they were.
 */
export function followsClock(display: Pick<ListDisplay, 'groupBy' | 'sortBy' | 'sortDir'> | undefined): boolean {
  return (display?.groupBy ?? 'day') === 'day' && (display?.sortBy ?? 'due') === 'due' && display?.sortDir !== 'desc'
}

export interface GatherOptions {
  /** The day a group lists, or null for groups that are not a day (Earlier, Done, Waiting). */
  dateOf: (g: ListGroup) => string | null
  /** With day parts: the key of the group a slot starting at `start` ("HH:MM") belongs in; null without parts. */
  partKeyOf: ((start: string) => string) | null
  /** A task's time in the day, for anchoring an empty slot (its due time or its slot's start). */
  timeOf: (task: Task) => string | null
}

const LAST = '99:99'

/** A top-level row and the subtasks drawn under it. */
function blockAt(rows: ListRow[], i: number): ListRow[] {
  const out = [rows[i]]
  for (let j = i + 1; j < rows.length && rows[j].depth > rows[i].depth; j++) out.push(rows[j])
  return out
}

/** Takes the slot's rows (with their subtasks) out of every group of its day, marked with the slot. */
function takeRows(days: ListGroup[], member: (r: ListRow) => boolean, slot: string): ListRow[][] {
  const blocks: ListRow[][] = []
  for (const g of days) {
    for (let i = 0; i < g.rows.length; i++) {
      if (!member(g.rows[i])) continue
      const block = blockAt(g.rows, i)
      g.rows.splice(i, block.length)
      blocks.push(block.map((x) => ({ ...x, slot })))
      i--
    }
  }
  return blocks
}

export function gatherSlotRows(groups: ListGroup[], views: ReadonlyMap<string, SlotView[]>, o: GatherOptions): ListGroup[] {
  if (![...views.values()].some((v) => v.length)) return groups
  const out = groups.map((g) => ({ ...g, rows: [...g.rows] }))
  const byDate = new Map<string, ListGroup[]>()
  for (const g of out) {
    const d = o.dateOf(g)
    if (d) byDate.set(d, [...(byDate.get(d) ?? []), g])
  }
  for (const [date, days] of byDate) {
    for (const v of views.get(date) ?? []) {
      // With day parts, the group of the slot's start (D2); else, or when that part has no group, the day's first group.
      const home = (o.partKeyOf && days.find((g) => g.key === o.partKeyOf!(v.slot.start))) || days[0]
      const order = [...v.open, ...v.done].map((x) => x.id)
      const member = (r: ListRow) => r.depth === 0 && !r.contextual && !r.slot && order.includes(r.task.id)
      // Where the first of them stands in its home group; it is the first removed there, so the index holds.
      let at = home.rows.findIndex(member)
      const blocks = takeRows(days, member, v.slot.id)
      blocks.sort((a, b) => order.indexOf(a[0].task.id) - order.indexOf(b[0].task.id))
      const gathered = blocks.flat()
      if (at < 0) {
        // No row of its own in the home group: by its start among the group's top rows, as an event anchors.
        const tops = home.rows.map((r, i) => ({ r, i })).filter(({ r }) => r.depth === 0 && !r.slot)
        at = tops.find(({ r }) => (o.timeOf(r.task) ?? LAST) > v.slot.start)?.i ?? home.rows.length
      }
      home.rows.splice(at, 0, ...gathered)
      const before = gathered[0]?.task.id ?? home.rows[at]?.task.id ?? null
      home.entries = [...(home.entries ?? []), { entry: { kind: 'slot', key: v.key, time: v.slot.start, end: formatTime(v.end), view: v }, before }]
    }
  }
  // Entries in the order their rows are drawn, whatever order the slots were gathered in.
  for (const g of out) {
    if (!g.entries) continue
    const pos = (id: string | null) => (id == null ? g.rows.length : g.rows.findIndex((r) => r.task.id === id))
    g.entries.sort((a, b) => pos(a.before) - pos(b.before))
  }
  return out
}
