import { describe, expect, it } from 'vitest'
import type { ListGroup, ListRow } from '../../lib/listGroups'
import type { Task } from '../../lib/types'
import { slotDrop } from './slotDrop'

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
