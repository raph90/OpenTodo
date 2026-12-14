// today-due-sort: with day parts on, a slotted task sorts in its slot's part and untimed tasks come last.
import { describe, expect, it } from 'vitest'
import { compareDueWithParts } from './dayLists'
import type { Task } from './types'

const DAY = '2026-12-14'
const mk = (id: string, over: Partial<Task> = {}) => ({ id, priority: 4, position: 0, evening: false, day_part: null, due: { date: DAY }, ...over }) as unknown as Task

describe('Due date order with day parts (today-due-sort)', () => {
  it('lists the 09:30 task, the 12:30 slot\'s tasks, the evening ones, then a task with no time last', () => {
    const label = mk('label'), doctor = mk('doctor', { position: 1 }), merge = mk('merge')
    const bins = mk('bins', { due: { date: DAY, time: '09:30' } })
    const plants = mk('plants', { evening: true, due: { date: DAY, time: '19:30' } })
    const brainstorm = mk('brainstorm', { evening: true, priority: 2 })
    const slot = new Map([['label', '12:30'], ['doctor', '12:30']])
    const order = compareDueWithParts(false, (t) => slot.get(t.id) ?? null)
    const sorted = [label, doctor, merge, bins, plants, brainstorm].sort(order).map((t) => t.id)
    expect(sorted).toEqual(['bins', 'label', 'doctor', 'plants', 'brainstorm', 'merge'])
  })
})
