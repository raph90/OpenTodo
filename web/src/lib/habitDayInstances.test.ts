import { describe, expect, it } from 'vitest'
import { completesDay, dayInstances, dayShare, instanceId, instanceQuiet, nextPending, planInstance, withShares } from './habitInstances'
import { habitExtraReminderId, habitReminderId } from './habitReminders'
import type { DayCell } from './habits'
import type { HabitInstance, Task } from './types'

const D = '2026-11-14'
const rec = (time: string, outcome: HabitInstance['outcome'], moved_to: string | null = null): HabitInstance =>
  ({ id: instanceId('h', D, time), series_id: 'h', date: D, time, moved_to, outcome, completed_at: outcome === 'open' ? null : 1, created_at: 1, deleted_at: null } as HabitInstance)

describe('a habit day\'s instances (habit-times D3)', () => {
  const times = ['09:00', '13:00', '18:00']

  it('is pending without records, sorted by the time each stands at', () => {
    const list = dayInstances('h', D, times, [rec('09:00', 'open', '19:00')])
    expect(list.map((i) => [i.time, i.at, i.state])).toEqual([['13:00', '13:00', 'pending'], ['18:00', '18:00', 'pending'], ['09:00', '19:00', 'pending']])
    expect(nextPending(list)!.time).toBe('13:00')
  })

  it('counts done and tiny, and knows a skip', () => {
    const list = dayInstances('h', D, times, [rec('09:00', 'done'), rec('13:00', 'tiny'), rec('18:00', 'skipped')])
    expect(dayShare(list)).toEqual({ done: 2, total: 3, tiny: true, skipped: true })
    expect(nextPending(list)).toBeNull()
  })

  it('completes the day only on the last pending instance with nothing skipped', () => {
    const two = dayInstances('h', D, times, [rec('09:00', 'done'), rec('13:00', 'done')])
    expect(completesDay(two, two.find((i) => i.time === '18:00')!, 'done')).toBe(true)
    const skipped = dayInstances('h', D, times, [rec('09:00', 'done'), rec('13:00', 'skipped')])
    expect(completesDay(skipped, skipped.find((i) => i.time === '18:00')!, 'done')).toBe(false)
    expect(completesDay(two, two.find((i) => i.time === '18:00')!, 'skipped')).toBe(false)
  })

  // RF2: times edited mid-day: a done record of a time no longer set still counts; the new time is not pending today.
  it('a done record of a removed time stands in for the day\'s new time', () => {
    const list = dayInstances('h', D, ['09:00', '14:30', '18:00'], [rec('09:00', 'done'), rec('14:00', 'done')])
    expect(dayShare(list)).toEqual({ done: 2, total: 3, tiny: false, skipped: false })
    expect(list.filter((i) => i.state === 'pending').map((i) => i.time)).toEqual(['18:00'])
  })

  it('an orphan record takes the nearest free set time', () => {
    const list = dayInstances('h', D, ['09:00', '14:30', '18:00'], [rec('09:00', 'done'), rec('17:50', 'done')])
    expect(list.filter((i) => i.state === 'pending').map((i) => i.time)).toEqual(['14:30'])
  })

  it('plans a record write with the fixed id and its keys on create', () => {
    const [i] = dayInstances('h', D, times, [])
    expect(planInstance(i, 'h', D, { outcome: 'done', completed_at: 5 }, 5)).toEqual({
      entity: 'habit_instance', entityId: instanceId('h', D, '09:00'),
      patch: { series_id: 'h', date: D, time: '09:00', moved_to: null, outcome: 'done', completed_at: 5, created_at: 5, deleted_at: null },
    })
    const [r] = dayInstances('h', D, times, [rec('09:00', 'open', '10:00')])
    expect(planInstance(r, 'h', D, { outcome: 'done', completed_at: 6 }, 6).patch).toEqual({ outcome: 'done', completed_at: 6 })
  })
})

describe('the thread\'s shares (habit-times D6)', () => {
  const times = ['09:00', '13:00', '18:00']
  const cells: DayCell[] = [{ date: '2026-11-13', state: 'blank', today: false }, { date: D, state: 'pending', today: true }]
  const series = { id: 'h', habit_times: times } as unknown as Task

  it('sets the share of a partly done day only; a blank earlier day with some done reads missed', () => {
    const y = { ...rec('09:00', 'done'), id: instanceId('h', '2026-11-13', '09:00'), date: '2026-11-13' }
    const out = withShares(cells, series, times, [y, rec('09:00', 'done'), rec('13:00', 'done'), rec('18:00', 'done')])
    expect(out[0]).toEqual({ date: '2026-11-13', state: 'missed', today: false, share: { done: 1, total: 3 } })
    expect(out[1].share).toBeUndefined() // all done: no share
  })

  it('leaves a habit without its own times as it was', () => {
    const legacy = { id: 'h' } as unknown as Task
    expect(withShares(cells, legacy, times, [rec('09:00', 'done')])).toBe(cells)
  })

  it('sets no share on a skipped or rest day', () => {
    const days: DayCell[] = [{ date: D, state: 'skipped', today: false }, { date: D, state: 'rest', today: false }]
    const out = withShares(days, series, times, [rec('09:00', 'done')])
    expect(out.map((c) => c.share)).toEqual([undefined, undefined])
  })
})

// C4/C19: the web twin of the server's instanceQuiet, read by local delivery (watcher, shell schedule).
describe('a habit time\'s reminder stays quiet for its instance (habit-times D5)', () => {
  const habit = { id: 'h', habit: true, habit_times: ['09:00', '13:00', '18:00'], habit_amount: null } as unknown as Task
  const fire = (h: number, m: number) => new Date(2026, 10, 14, h, m).getTime()
  const of = (...rs: HabitInstance[]) => (id: string) => rs.find((r) => r.id === id)

  it('done, tiny, skipped or moved: quiet; open or no record: fires', () => {
    for (const o of ['done', 'tiny', 'skipped'] as const) expect(instanceQuiet(habit, habitExtraReminderId('h', 1), fire(13, 0), of(rec('13:00', o))), o).toBe(true)
    expect(instanceQuiet(habit, habitExtraReminderId('h', 1), fire(13, 0), of(rec('13:00', 'open', '15:00')))).toBe(true)
    expect(instanceQuiet(habit, habitExtraReminderId('h', 1), fire(13, 0), of(rec('13:00', 'open')))).toBe(false)
    expect(instanceQuiet(habit, habitReminderId('h'), fire(9, 0), of(rec('13:00', 'done')))).toBe(false)
  })

  it('another day\'s record, a one-off or another task\'s reminder, a habit without instances: fires', () => {
    expect(instanceQuiet(habit, habitReminderId('h'), fire(9, 0) + 86400000, of(rec('09:00', 'done')))).toBe(false)
    expect(instanceQuiet(habit, 'one-off', fire(15, 0), of(rec('13:00', 'open', '15:00')))).toBe(false)
    expect(instanceQuiet({ ...habit, habit_times: undefined } as Task, habitReminderId('h'), fire(9, 0), of(rec('09:00', 'done')))).toBe(false)
    expect(instanceQuiet({ ...habit, habit_amount: 2 } as Task, habitReminderId('h'), fire(9, 0), of(rec('09:00', 'done')))).toBe(false)
  })
})
