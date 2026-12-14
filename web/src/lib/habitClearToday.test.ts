// habit-skip-fixes: clearing today's check-in or skip brings the habit back to today.
import { describe, expect, it } from 'vitest'
import { planPastDay } from './habitLog'
import { occurrenceId } from './ids'
import type { Task } from './types'

const mkTask = (over: Partial<Task> = {}): Task => ({
  id: 't1', title: 'Task', description: '', project_id: null, section_id: null, parent_id: null,
  due: null, start_date: null, deadline: null, priority: 4, labels: [], position: 0,
  completed_at: null, deleted_at: null, created_at: 1, recurrence: null, series_id: null,
  occurrence_date: null, split_from: null, skipped: false, tiny: false, habit: false,
  habit_tiny: '', habit_anchor: '', habit_graduated_at: null, habit_color: '',
  habit_target: 0, habit_period: '', habit_amount: 0, habit_step: 1, habit_unit: '',
  day_part: null, evening: false, energy: '', estimate_minutes: null, actual_minutes: null,
  assignee_id: null, rotation: [], custom_fields: {}, origin: '', location: '',
  billing_text: '', requester: '', billable: false, ical_extra: '', notes_doc: '',
  _clock: {}, ...over,
} as Task)

const series = mkTask({ id: 'car', habit: true, recurrence: 'every monday, tuesday, wednesday, thursday, friday', due: { date: '2026-12-15', time: '15:00' } })
const rec = (date: string, extra: Partial<Task> = {}) => mkTask({ id: occurrenceId('car', date), series_id: 'car', due: { date, time: '15:00' }, occurrence_date: date, completed_at: 1, ...extra })

describe("clearing today's record", () => {
  it("moves the habit back to today, so today is due again (Charge the car, 14 December)", () => {
    const changes = planPastDay(series, [series, rec('2026-12-14', { skipped: true })], '2026-12-14', 'clear', 2, '2026-12-14')!
    expect(changes).toContainEqual({ entity: 'task', entityId: occurrenceId('car', '2026-12-14'), patch: { deleted_at: 2 } })
    const move = changes.find((c) => c.entityId === 'car')
    expect(move?.patch).toMatchObject({ due: { date: '2026-12-14', time: '15:00' } })
  })

  it("leaves the habit on its later day when a later day has a live record (an early check-in)", () => {
    const changes = planPastDay(series, [series, rec('2026-12-14', { skipped: true }), rec('2026-12-15')], '2026-12-14', 'clear', 2, '2026-12-14')!
    expect(changes.some((c) => c.entityId === 'car')).toBe(false)
    // A deleted later record does not hold it there.
    const back = planPastDay(series, [series, rec('2026-12-14', { skipped: true }), rec('2026-12-15', { deleted_at: 1 })], '2026-12-14', 'clear', 2, '2026-12-14')!
    expect(back.some((c) => c.entityId === 'car')).toBe(true)
  })

  it("leaves the habit where it stands for an earlier day", () => {
    const changes = planPastDay(series, [series, rec('2026-12-11', { skipped: true })], '2026-12-11', 'clear', 2, '2026-12-14')!
    expect(changes.some((c) => c.entityId === 'car')).toBe(false)
  })
})
