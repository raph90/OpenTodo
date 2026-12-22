import { describe, expect, it } from 'vitest'
import { gatherSlotRows } from './slotRows'
import type { ListGroup, ListRow } from './listGroups'
import type { Slot, Task } from './types'
import type { SlotView } from './slots'

const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, title: id, due: { date: '2026-11-13' }, completed_at: null, deleted_at: null, ...extra }) as Task
const row = (t: Task, depth = 0, parent: string | null = null): ListRow => ({ task: t, depth, parent, hasChildren: false, collapsed: false, breadcrumb: null })
const view = (id: string, start: string, end: string, open: Task[], done: Task[] = []): SlotView => {
  const [h, m] = start.split(':').map(Number); const [eh, em] = end.split(':').map(Number)
  return { key: `slot:${id}`, slot: { id, title: id, date: '2026-11-13', start, minutes: (eh * 60 + em) - (h * 60 + m), task_ids: [...open, ...done].map((x) => x.id) } as Slot,
    start: h * 60 + m, end: eh * 60 + em, open, done, estimate: 0, counted: 0, overfull: false, instanceIds: [], instances: { done: 0, total: 0 }, instanceRecords: [] }
}
const group = (key: string, rows: ListRow[]): ListGroup => ({ key, heading: key, rows })
const ids = (g: ListGroup) => g.rows.map((r) => `${r.task.id}${r.slot ? '@' + r.slot : ''}`)
const today = (o: Partial<Parameters<typeof gatherSlotRows>[2]> = {}) => ({ dateOf: () => '2026-11-13', partKeyOf: null, timeOf: (x: Task) => x.due?.time ?? null, ...o })

describe('gatherSlotRows (today-slot-rows D2)', () => {
  it("gathers a slot's rows in the slot's order where the first stood, and anchors its entry before them", () => {
    const [a, b, c, x] = [task('a'), task('b'), task('c'), task('x', { due: { date: '2026-11-13', time: '09:00' } })]
    const g = group('today', [row(c), row(x), row(a), row(b)])
    const [out] = gatherSlotRows([g], new Map([['2026-11-13', [view('s', '16:00', '16:45', [a, b, c])]]]), today())
    expect(ids(out)).toEqual(['a@s', 'b@s', 'c@s', 'x'])
    expect(out.entries).toEqual([expect.objectContaining({ before: 'a', entry: expect.objectContaining({ kind: 'slot', key: 'slot:s', time: '16:00', end: '16:45' }) })])
  })

  it('moves subtasks with their parent and keeps their depth', () => {
    const [a, a1, b] = [task('a'), task('a1', { parent_id: 'a' }), task('b')]
    const g = group('today', [row(b), row(a), row(a1, 1, 'a')])
    const [out] = gatherSlotRows([g], new Map([['2026-11-13', [view('s', '10:00', '11:00', [a])]]]), today())
    expect(ids(out)).toEqual(['b', 'a@s', 'a1@s'])
    expect(out.rows[2].depth).toBe(1)
  })

  it('keeps a timed task its time and still gathers it; leaves other slots and days alone', () => {
    const [a, t, o] = [task('a'), task('t', { due: { date: '2026-11-13', time: '10:15' } }), task('o')]
    const g = group('today', [row(o), row(t), row(a)])
    const [out] = gatherSlotRows([g], new Map([['2026-11-13', [view('s', '10:00', '11:00', [t, a]), view('u', '14:00', '15:00', [o])]]]), today())
    expect(ids(out)).toEqual(['o@u', 't@s', 'a@s'])
    expect(out.rows[1].task.due?.time).toBe('10:15')
    expect(out.entries!.map((e) => e.before)).toEqual(['o', 't'])
  })

  it('an empty slot still gets its entry, anchored by its start', () => {
    const [early, late] = [task('e', { due: { date: '2026-11-13', time: '08:00' } }), task('l', { due: { date: '2026-11-13', time: '18:00' } })]
    const g = group('today', [row(early), row(late)])
    const [out] = gatherSlotRows([g], new Map([['2026-11-13', [view('s', '12:00', '13:00', [])]]]), today())
    expect(out.entries).toEqual([expect.objectContaining({ before: 'l' })])
  })

  it("with day parts, gathers into the group of the slot's start", () => {
    const [a, b] = [task('a', { evening: true }), task('b')]
    const groups = [group('afternoon', [row(b)]), group('evening', [row(a)])]
    const out = gatherSlotRows(groups, new Map([['2026-11-13', [view('s', '16:00', '17:00', [a, b])]]]), today({ partKeyOf: () => 'afternoon' }))
    expect(out.map(ids)).toEqual([['a@s', 'b@s'], []])
  })

  it('leaves groups without a date (Earlier, Done) alone', () => {
    const a = task('a')
    const g = group('done', [row(a)])
    const [out] = gatherSlotRows([g], new Map([['2026-11-13', [view('s', '10:00', '11:00', [a])]]]), today({ dateOf: () => null }))
    expect(ids(out)).toEqual(['a'])
    expect(out.entries).toBeUndefined()
  })
})
