// Every day at… after placing (OpenSpec change today-habit-deck D6), its review fixes: an answered
// placement stays, the open placement's one-off reminder goes, and a habit timed by its reminders
// changes only the placed time.
import { describe, expect, it } from 'vitest'
import { planEveryDayAt } from './habitActions'
import { dayInstances, instanceId } from './habitInstances'
import { habitExtraReminderId, habitReminderId } from './habitReminders'
import { instanceReminderId } from './habitTimes'
import type { HabitInstance, Reminder, Task } from './types'

const TODAY = '2026-11-25'
const NOW = Date.UTC(2026, 10, 25, 7)
const rem = (id: string, offset: number | null, kind = 'relative'): Reminder =>
  ({ id, task_id: 'h', kind, offset_minutes: offset, fire_at: null, deleted_at: null } as unknown as Reminder)
const record = (time: string, over: Partial<HabitInstance> = {}): HabitInstance =>
  ({ id: instanceId('h', TODAY, time), series_id: 'h', date: TODAY, time, moved_to: '09:30', outcome: 'open', completed_at: null, created_at: 1, deleted_at: null, ...over } as HabitInstance)
const habit = (over: Partial<Task> = {}): Task =>
  ({ id: 'h', title: 'Vitamins', habit: true, due: { date: TODAY, time: '08:00' }, recurrence: 'every day', ...over } as Task)
const deleted = (changes: ReturnType<typeof planEveryDayAt>, entity: string) =>
  (changes ?? []).filter((c) => c.entity === entity && (c.patch as { deleted_at?: number }).deleted_at === NOW).map((c) => c.entityId)

describe('Every day at… after a placement', () => {
  it('takes back an open placement and its one-off reminder', () => {
    const placed = record('08:00')
    const reminders = [rem(habitReminderId('h'), 0), rem(instanceReminderId(placed.id), null, 'absolute')]
    const changes = planEveryDayAt(habit({ habit_times: ['08:00', '13:00', '20:00'] }), '08:00', '09:30', reminders, [placed], TODAY, NOW)
    expect(deleted(changes, 'habit_instance')).toEqual([placed.id])
    expect(deleted(changes, 'reminder')).toContain(instanceReminderId(placed.id))
  })

  it('a placement already checked in keeps its outcome, on the new time', () => {
    const done = record('08:00', { moved_to: '21:00', outcome: 'done', completed_at: NOW - 1, _clock: { outcome: 5 } } as unknown as Partial<HabitInstance>)
    const times = ['08:00', '13:00', '20:00']
    const changes = planEveryDayAt(habit({ habit_times: times }), '08:00', '21:00', [], [done], TODAY, NOW)!
    const moved = changes.find((c) => c.entity === 'habit_instance' && c.entityId === instanceId('h', TODAY, '21:00'))
    expect(moved?.patch).toMatchObject({ time: '21:00', outcome: 'done', completed_at: NOW - 1, moved_to: null })
    // Local metadata never becomes an op field.
    expect(Object.keys(moved!.patch).filter((k) => k.startsWith('_'))).toEqual([])
    // Read with the new times, 21:00 is done and 13:00 is still pending.
    const after = [{ ...done, deleted_at: NOW }, { ...done, ...(moved!.patch as object), id: moved!.entityId } as HabitInstance]
    const list = dayInstances('h', TODAY, ['13:00', '20:00', '21:00'], after)
    expect(list.map((i) => `${i.time}:${i.state}`)).toEqual(['13:00:pending', '20:00:pending', '21:00:done'])
  })

  it('a habit timed by its reminders changes only the placed time', () => {
    // 08:00, 13:00 and 20:00: the due time and two later reminders at +300 and +720.
    const reminders = [rem(habitReminderId('h'), 0), rem(habitExtraReminderId('h', 1), 300), rem(habitExtraReminderId('h', 2), 720)]
    const changes = planEveryDayAt(habit(), '08:00', '09:30', reminders, [], TODAY, NOW)!
    const task = changes.find((c) => c.entity === 'task')!.patch as { due?: { time?: string } }
    expect(task.due?.time).toBe('09:30')
    const offset = (n: number) => (changes.find((c) => c.entityId === habitExtraReminderId('h', n))?.patch as { offset_minutes?: number } | undefined)?.offset_minutes
    // 13:00 and 20:00 stay where they were: 210 and 630 minutes after 09:30.
    expect([offset(1), offset(2)]).toEqual([210, 630])
  })
})
