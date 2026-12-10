import { describe, expect, it } from 'vitest'
import { habitExtraReminderId, habitReminderId } from './habitReminders'
import { habitTimesOf, hasInstances } from './habitTimes'
import type { Reminder, Task } from './types'

const rem = (id: string, task: string, offset: number): Reminder =>
  ({ id, task_id: task, kind: 'relative', offset_minutes: offset, fire_at: null, deleted_at: null } as unknown as Reminder)

describe('a habit\'s times (habit-times D1, D8)', () => {
  it('reads habit_times when set, sorted and distinct', () => {
    const t = { id: 'h', due: { date: '2026-11-14', time: '09:00' }, habit_times: ['18:00', '09:00', '13:00', '13:00'] } as unknown as Task
    expect(habitTimesOf(t, [])).toEqual(['09:00', '13:00', '18:00'])
  })
  it('falls back to the reminders of a habit saved before this change', () => {
    const t = { id: 'h', due: { date: '2026-11-14', time: '10:50' }, habit_times: [] } as unknown as Task
    const r = [rem(habitReminderId('h'), 'h', 0), rem(habitExtraReminderId('h', 1), 'h', 190), rem(habitExtraReminderId('h', 2), 'h', 430)]
    expect(habitTimesOf(t, r)).toEqual(['10:50', '14:00', '18:00'])
  })
  it('keeps valid times only, at most six', () => {
    const t = { id: 'h', due: null, habit_times: ['7:00', '25:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00'] } as unknown as Task
    expect(habitTimesOf(t, [])).toEqual(['08:00', '09:00', '10:00', '11:00', '12:00', '13:00'])
  })
  it('an amount habit and a one-time habit have no instances', () => {
    expect(hasInstances({ habit_amount: 3 } as unknown as Task, ['09:00', '13:00'])).toBe(false)
    expect(hasInstances({ habit_amount: 0 } as unknown as Task, ['09:00'])).toBe(false)
    expect(hasInstances({ habit_amount: 0 } as unknown as Task, ['09:00', '13:00'])).toBe(true)
  })
})
