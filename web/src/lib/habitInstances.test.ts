// A habit with several reminder times on the calendar (fork: habit-reminder-instances): a block at
// each time on every day it is scheduled, its own day included, as long as its estimate, fixed.
import { describe, expect, it } from 'vitest'
import { projectedOccurrences, withReminderInstances } from './occurrences'
import type { Task } from './types'

const TODAY = '2026-12-09'
function habit(over: Partial<Task> = {}): Task {
  return { id: 'water', title: 'Drink water', due: { date: TODAY, time: '10:50' }, recurrence: 'every day', habit: true, estimate_minutes: 5, priority: 4, position: 1, project_id: null, completed_at: null, deleted_at: null, ...over } as Task
}
const times = (x: Task) => (x.id === 'water' ? ['10:50', '14:00', '18:00'] : [])

describe('withReminderInstances', () => {
  it('draws a block at each reminder time on each scheduled day, its own day included, fixed and as long as its estimate', () => {
    const s = habit()
    const out = withReminderInstances(projectedOccurrences([s], [], TODAY, TODAY, '2026-12-10'), [s], times, TODAY, '2026-12-10')
    const at = (date: string) => out.filter((p) => p.date === date).map((p) => p.time).sort()
    // Its own day: the series' block stands at 10:50; the later times are added.
    expect(at(TODAY)).toEqual(['14:00', '18:00'])
    expect(at('2026-12-10')).toEqual(['10:50', '14:00', '18:00'])
    expect(out.every((p) => p.actionable === false && p.estimate_minutes === 5)).toBe(true)
    expect(new Set(out.map((p) => p.id)).size).toBe(out.length)
  })

  it('leaves a habit with one reminder time, and a task, as they were', () => {
    const run = habit({ id: 'run', title: 'Run' })
    const plain = { ...habit({ id: 'call', title: 'Call home' }), habit: false } as Task
    const before = projectedOccurrences([run, plain], [], TODAY, TODAY, '2026-12-10')
    expect(withReminderInstances(before, [run, plain], times, TODAY, '2026-12-10')).toEqual(before)
  })
})
