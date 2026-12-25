// Start focus in a native row's hold menu (focus-phone-flowtime D1): an open task whose
// workspace has Focus on offers it, sending the `focus` task intent; a completed task, a
// task whose workspace has Focus off and a read-only list do not.
import { describe, expect, it } from 'vitest'
import type { Task } from '../../lib/types'
import { flatRow } from '../../lib/listGroups'
import { rowView, type RowInput } from './listParts'

const base: RowInput = { today: '2026-12-24', projectMap: new Map(), labelMap: new Map(), progress: new Map() }
const task = (over: Partial<Task> = {}) => ({ id: 't1', title: 'Write the report', labels: [], priority: 4, ...over }) as unknown as Task
const ids = (t: Task, input: Partial<RowInput>) => rowView(flatRow(t), { ...base, ...input }).actions.map((a) => a.id)

describe('Start focus in a native row menu', () => {
  it('offers Start focus for an open task while Focus is on, sending the focus intent', () => {
    const row = rowView(flatRow(task()), { ...base, focus: () => true })
    expect(row.actions.map((a) => a.id)).toEqual(expect.arrayContaining(['complete', 'focus']))
    expect(row.actions.find((a) => a.id === 'focus')).toMatchObject({ label: 'Start focus', icon: 'clock', task: { action: 'focus', ids: ['t1'] } })
  })

  it('asks per task: Focus off for its workspace gives no Start focus', () => {
    const on = (t: Task) => t.project_id !== 'off'
    expect(ids(task({ project_id: 'off' }), { focus: on })).not.toContain('focus')
    expect(ids(task({ project_id: 'on' }), { focus: on })).toContain('focus')
    expect(ids(task(), {})).not.toContain('focus')
  })

  it('gives a completed task and a read-only list no Start focus', () => {
    expect(ids(task({ completed_at: Date.UTC(2026, 11, 24, 9) }), { focus: () => true })).not.toContain('focus')
    expect(ids(task(), { focus: () => true, readOnly: true })).toEqual([])
  })
})

it('keeps focus and reordering within the native row menu limit', () => {
  const row = rowView(flatRow(task()), { ...base, focus: () => true }, true)
  expect(row.actions.length).toBeLessThanOrEqual(12)
  expect(row.actions.map((a) => a.id)).toEqual(expect.arrayContaining(['focus', 'select', 'move-up', 'move-down', 'more', 'delete']))
})
