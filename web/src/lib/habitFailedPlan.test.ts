// A habit record's writes clear a stale failed mark (fork: habit-failed), so a skip or a
// completion merged after a Failed on another device, or a recreated record, converges.
import { describe, expect, it } from 'vitest'
import { parseRule, type Rule } from './recurrence'
import { planCompletion, planSkip, recordFields } from './recurring'
import type { Task } from './types'

const task = (over: Partial<Task>): Task => ({
  id: 'h', title: 'T', description: '', project_id: null, parent_id: null, priority: 4, due: null, labels: [], position: 0,
  created_at: 1, completed_at: null, deleted_at: null, estimate_minutes: null, recurrence: null, series_id: null,
  assignee_id: null, section_id: null, ical_extra: null, _clock: {}, ...over,
} as Task)
const rule = (s: string): Rule => { const r = parseRule(s); if (!r.ok) throw new Error(s); return r.rule }

describe('a habit record writes failed: false', () => {
  const series = task({ habit: true, recurrence: 'every day', due: { date: '2026-12-15' } })
  it('when it is created, completed or skipped', () => {
    expect(recordFields(series, '2026-12-15', 1, '2026-12-15').failed).toBe(false)
    const done = planCompletion(series, rule('every day'), [series], 1, '2026-12-15')
    expect(done?.kind === 'roll' ? done.changes[0].patch.failed : undefined).toBe(false)
    expect(planSkip(series, rule('every day'), 1, '2026-12-15', [series])?.[0].patch.failed).toBe(false)
  })
  it('but a plain repeating task does not', () => {
    expect(recordFields(task({ recurrence: 'every day', due: { date: '2026-12-15' } }), '2026-12-15', 1, '2026-12-15')).not.toHaveProperty('failed')
  })
})
