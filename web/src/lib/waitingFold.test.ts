// Collapse waiting steps (fork: hide-dependents): a group keeps its available rows; steps waiting
// in sequence and tasks blocked by an open task fold under one row, counted apart.
import { describe, expect, it } from 'vitest'
import { flatRow, type ListGroup, type ListRow } from './listGroups'
import type { Task } from './types'
import { foldWaiting } from './waitingFold'

const task = (id: string) => ({ id, title: id }) as Task
const row = (id: string, depth = 0): ListRow => ({ ...flatRow(task(id)), depth, parent: depth ? 'x' : null })
const ids = (g: ListGroup) => g.rows.map((r) => r.task.id)
const opts = (open = false) => ({ waits: (id: string) => id.startsWith('w'), blocked: (id: string) => id.startsWith('b'), open: () => open })

describe('foldWaiting', () => {
  it('keeps the available rows and folds the waiting and blocked ones, counted apart', () => {
    const g: ListGroup = { key: 's1', heading: 'Kitchen', count: 5, rows: [row('a'), row('w1'), row('w1-sub', 1), row('b1'), row('a2'), row('w2')] }
    const [out] = foldWaiting([g], opts())
    expect(ids(out)).toEqual(['a', 'a2'])
    expect(out.waitingFold).toEqual({ steps: 2, blocked: 1, open: false, key: 's1' })
    expect(out.count).toBe(5)
  })

  it('an opened group keeps every row and says so', () => {
    const g: ListGroup = { key: 's1', heading: null, rows: [row('a'), row('w1')] }
    const [out] = foldWaiting([g], opts(true))
    expect(ids(out)).toEqual(['a', 'w1'])
    expect(out.waitingFold).toEqual({ steps: 1, blocked: 0, open: true, key: 's1' })
  })

  it('a group with nothing waiting is the same object; a waiting subtask under an available row stays', () => {
    const g: ListGroup = { key: 's1', heading: null, rows: [row('a'), row('w-sub', 1)] }
    const groups = [g]
    expect(foldWaiting(groups, opts())[0]).toBe(g)
  })

  it('a contextual row never folds', () => {
    const g: ListGroup = { key: 's1', heading: null, rows: [{ ...row('w1'), contextual: true }] }
    expect(foldWaiting([g], opts())[0]).toBe(g)
  })
})
