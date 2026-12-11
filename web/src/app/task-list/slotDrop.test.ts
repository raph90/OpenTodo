import { describe, expect, it, vi } from 'vitest'
import type { ListGroup, ListRow } from '../../lib/listGroups'
import type { Task } from '../../lib/types'
import { instanceSlotDrop, slotDrop, withSlotDrops } from './slotDrop'

const task = (id: string): Task => ({ id, title: id, due: { date: '2026-11-13' }, completed_at: null, deleted_at: null }) as Task
const row = (id: string, slot?: string, depth = 0): ListRow => ({ task: task(id), depth, parent: null, hasChildren: false, collapsed: false, breadcrumb: null, ...(slot ? { slot } : {}) })
// Loose, then slot s: a, b (b has a subtask b1), c, then loose2.
const groups: ListGroup[] = [{ key: 'today', heading: null, rows: [row('loose'), row('a', 's'), row('b', 's'), row('b1', 's', 1), row('c', 's'), row('loose2')] }]
const upper = () => 'before' as const
const lower = () => 'after' as const

describe('slotDrop (fork: today-slot-rows D5)', () => {
  it('onto the slot row: join at the end', () => {
    expect(slotDrop(groups, task('loose'), 'slot:s', upper)?.drop).toEqual({ slot: 's', before: null })
  })
  it("over a slot's row: before it in its upper half, before the next of the slot in its lower half", () => {
    expect(slotDrop(groups, task('loose'), 'task:b', upper)).toEqual({ indicator: { id: 'b', zone: 'before' }, drop: { slot: 's', before: 'b' } })
    expect(slotDrop(groups, task('loose'), 'task:b', lower)?.drop).toEqual({ slot: 's', before: 'c' })
    expect(slotDrop(groups, task('loose'), 'task:c', lower)?.drop).toEqual({ slot: 's', before: null })
  })
  it('a subtask row stands for its parent: the line goes after the parent\'s subtree', () => {
    expect(slotDrop(groups, task('a'), 'task:b1', upper)).toEqual({ indicator: { id: 'b1', zone: 'after' }, drop: { slot: 's', before: 'c' } })
  })
  it('reorders within the slot; over itself, nothing', () => {
    expect(slotDrop(groups, task('c'), 'task:a', upper)?.drop).toEqual({ slot: 's', before: 'a' })
    expect(slotDrop(groups, task('a'), 'task:a', upper)).toBeNull()
  })
  it("a slot's task over a row outside the slot: leave", () => {
    expect(slotDrop(groups, task('a'), 'task:loose2', upper)?.drop).toEqual({ leave: 's' })
    expect(slotDrop(groups, task('a'), 'today-group:afternoon', upper)?.drop).toEqual({ leave: 's' })
  })
  it('a free task over a free row is not a slot drop', () => {
    expect(slotDrop(groups, task('loose'), 'task:loose2', upper)).toBeNull()
    expect(slotDrop(groups, task('loose'), null, upper)).toBeNull()
  })
})

describe('slot drops keep the day order\'s guards (review)', () => {
  it('a subtask or a context row is never a slot drop', () => {
    expect(slotDrop(groups, task('b1'), 'task:a', upper)).toBeNull()
    expect(slotDrop(groups, task('b1'), 'slot:s', upper)).toBeNull()
    const ctx: ListGroup[] = [{ ...groups[0], rows: [{ ...row('k'), contextual: true }, ...groups[0].rows] }]
    expect(slotDrop(ctx, task('k'), 'slot:s', upper)).toBeNull()
  })
  it('a drag of several ticked tasks is the list\'s own', () => {
    const base = { resolve: vi.fn(() => null), move: vi.fn(async () => undefined) }
    const wrapped = withSlotDrops(base, () => groups, () => new Set(['loose', 'loose2']))!
    expect(wrapped.resolve(task('loose'), 'slot:s', 0, { start: 0, dx: 0, step: 1 } as never, 0)).toBeNull()
    expect(base.resolve).toHaveBeenCalled()
  })
  it('leaving shows the list\'s line without its note, since the task keeps its date', () => {
    const base = { resolve: vi.fn(() => ({ indicator: { id: 'loose2', zone: 'before' as const, note: 'Move to Tue' }, drop: { kind: 'day' as const, at: { before: 'loose2' } } })), move: vi.fn(async () => undefined) }
    const wrapped = withSlotDrops(base, () => groups, () => new Set<string>())!
    expect(wrapped.resolve(task('a'), 'task:loose2', 0, { start: 0, dx: 0, step: 1 } as never, 0)).toEqual({ indicator: { id: 'loose2', zone: 'before' }, drop: { leave: 's' } })
  })
})

describe('an instance row dragged onto or out of a slot (habit-times D4)', () => {
  it('onto a slot row: join it', () => {
    expect(instanceSlotDrop('habit:h@09:00', 'slot:s', null)).toEqual({ seriesId: 'h', time: '09:00', slot: 's' })
    expect(instanceSlotDrop('habit:h@09:00', 'slot:t', 's')).toEqual({ seriesId: 'h', time: '09:00', slot: 't' })
  })
  it('anywhere else from its slot: leave it; onto its own slot or from no slot: nothing', () => {
    expect(instanceSlotDrop('habit:h@09:00', 'task:x', 's')).toEqual({ seriesId: 'h', time: '09:00', leave: 's' })
    expect(instanceSlotDrop('habit:h@09:00', null, 's')).toEqual({ seriesId: 'h', time: '09:00', leave: 's' })
    expect(instanceSlotDrop('habit:h@09:00', 'slot:s', 's')).toBeNull()
    expect(instanceSlotDrop('habit:h@09:00', 'task:x', null)).toBeNull()
  })
  it('a row that is not an instance never drops on a slot', () => {
    expect(instanceSlotDrop('habit:h', 'slot:s', null)).toBeNull()
    expect(instanceSlotDrop('event:e', 'slot:s', null)).toBeNull()
  })
})
