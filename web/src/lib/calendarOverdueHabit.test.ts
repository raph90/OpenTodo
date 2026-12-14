// calendar-overdue-habits: a habit left on a missed day is drawn on today, as Today lists it.
import { describe, expect, it } from 'vitest'
import { calendarTasks, standOnToday } from './calendar'
import type { Task } from './types'

const base = {
  id: 'w', title: 'Drink water', description: '', project_id: null, section_id: null, parent_id: null,
  start_date: null, deadline: null, priority: 4, labels: [], position: 0, completed_at: null, deleted_at: null,
  created_at: 1, recurrence: 'every day', series_id: null, occurrence_date: null, split_from: null, skipped: false,
  tiny: false, habit: true, habit_tiny: '', habit_anchor: '', habit_graduated_at: null, habit_color: '',
  habit_target: 0, habit_period: '', habit_amount: 3, habit_step: 1, habit_unit: 'glasses', day_part: null,
  evening: false, energy: '', estimate_minutes: null, actual_minutes: null, assignee_id: null, rotation: [],
  custom_fields: {}, origin: '', location: '', billing_text: '', requester: '', billable: false, ical_extra: '',
  notes_doc: '', _clock: {},
} as unknown as Task

describe('standOnToday', () => {
  it('stands an overdue open habit on today at its time (Drink water at 12:00, left on 13 December)', () => {
    const water = { ...base, due: { date: '2026-12-13', time: '12:00' } }
    expect(standOnToday(water, '2026-12-14').due).toEqual({ date: '2026-12-14', time: '12:00' })
    expect(calendarTasks([standOnToday(water, '2026-12-14')], [], '2026-12-14', '2026-12-14').map((t) => t.id)).toEqual(['w'])
  })
  it('leaves a habit due today or later, a task and a graduated habit alone', () => {
    const later = { ...base, due: { date: '2026-12-15', time: '12:00' } }
    expect(standOnToday(later, '2026-12-14')).toBe(later)
    const task = { ...base, habit: false, due: { date: '2026-12-13', time: null } }
    expect(standOnToday(task, '2026-12-14')).toBe(task)
    const graduated = { ...base, habit_graduated_at: 5, due: { date: '2026-12-13', time: null } }
    expect(standOnToday(graduated, '2026-12-14')).toBe(graduated)
  })
})
