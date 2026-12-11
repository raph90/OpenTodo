import { describe, expect, it } from 'vitest'
import { habitExtraReminderId, habitReminderId } from './habitReminders'
import { habitTimesOf, hasInstances, planTimesReminders, remindBeforeOf } from './habitTimes'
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
    expect(hasInstances({ habit_amount: 3, habit_times: ['09:00', '13:00'] } as unknown as Task, ['09:00', '13:00'])).toBe(false)
    expect(hasInstances({ habit_amount: 0, habit_times: ['09:00'] } as unknown as Task, ['09:00'])).toBe(false)
    expect(hasInstances({ habit_amount: 0, habit_times: ['09:00', '13:00'] } as unknown as Task, ['09:00', '13:00'])).toBe(true)
  })
  it('a habit has instances only once habit_times is set: reminder times alone do not make them (D8)', () => {
    const three = ['09:00', '13:00', '18:00']
    expect(hasInstances({ habit_amount: 0, habit_times: [] } as unknown as Task, three)).toBe(false)
    expect(hasInstances({ habit_amount: 0 } as unknown as Task, three)).toBe(false)
    expect(hasInstances({ habit_amount: 0, habit_times: three } as unknown as Task, three)).toBe(true)
  })
})

describe('reminders relative to the times (habit-times D5)', () => {
  const due = { date: '2026-11-14', time: '09:00' }
  it('one reminder per time, all the same minutes before', () => {
    const ch = planTimesReminders('h', due, ['09:00', '13:00', '18:00'], 10, [], 1)
    const byId = Object.fromEntries(ch.map((c) => [c.entityId, (c.patch as { offset_minutes: number }).offset_minutes]))
    expect(byId[habitReminderId('h')]).toBe(-10)
    expect(byId[habitExtraReminderId('h', 1)]).toBe(230)
    expect(byId[habitExtraReminderId('h', 2)]).toBe(530)
  })
  it('off deletes them, and the setting reads back', () => {
    const live = [rem(habitReminderId('h'), 'h', -10), rem(habitExtraReminderId('h', 1), 'h', 230)]
    expect(remindBeforeOf({ id: 'h' } as Task, live)).toBe(10)
    const off = planTimesReminders('h', due, ['09:00', '13:00'], null, live, 2)
    expect(off.length).toBe(2)
    expect(off.every((c) => (c.patch as { deleted_at: number }).deleted_at === 2)).toBe(true)
    expect(remindBeforeOf({ id: 'h' } as Task, [])).toBeNull()
  })
  it('drops reminders beyond the times', () => {
    const live = [rem(habitReminderId('h'), 'h', 0), rem(habitExtraReminderId('h', 1), 'h', 240), rem(habitExtraReminderId('h', 2), 'h', 540)]
    const ch = planTimesReminders('h', due, ['09:00', '13:00'], 0, live, 3)
    expect(ch.filter((c) => (c.patch as { deleted_at: number | null }).deleted_at === 3).map((c) => c.entityId)).toEqual([habitExtraReminderId('h', 2)])
  })
})
