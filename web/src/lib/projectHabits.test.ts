// A habit in a project's list (fork: project-habit-rows): which rows the habit's row stands for,
// and the day mark it shows.
import { describe, expect, it } from 'vitest'
import { occurrenceId } from './ids'
import { consolidateHabitMatches, drawsAsHabitRow, habitTodayMark, isOpenHabitRecord } from './projectHabits'
import { taskIndexOf } from './liveTasks'
import type { Task } from './types'

const TODAY = '2026-12-09'
function task(over: Partial<Task>): Task {
  return { id: 'x', title: 'X', due: null, recurrence: null, habit: false, series_id: null, project_id: 'p', completed_at: null, deleted_at: null, habit_graduated_at: null, priority: 4, position: 1, ...over } as Task
}
const series = task({ id: 'h', title: 'Stretch', habit: true, recurrence: 'every day', due: { date: TODAY } })
const record = (date: string, over: Partial<Task> = {}) => task({ id: occurrenceId('h', date), series_id: 'h', occurrence_date: date, due: { date }, ...over } as Partial<Task>)

it('hides only records whose open habit also matched, preserving match order', () => {
  const moved = record('2026-12-08', { due: { date: '2026-12-10' } })
  const done = record('2026-12-07', { completed_at: 1 })
  const other = task({ id: 'entry', series_id: 'other' })
  const here = taskIndexOf([series, moved, done, other])
  expect(consolidateHabitMatches([moved, other, series, done], here)).toEqual([other, series])
  expect(consolidateHabitMatches([moved, done], here)).toEqual([moved, done])
})

describe('isOpenHabitRecord', () => {
  it('is true for an open habit’s moved entry and its done and skipped records, not the habit or a task', () => {
    const moved = record('2026-12-08', { due: { date: '2026-12-10' } })
    const done = record('2026-12-07', { completed_at: 1 })
    const plain = task({ id: 'plain' })
    const map = taskIndexOf([series, moved, done, plain])
    expect(isOpenHabitRecord(moved, map)).toBe(true)
    expect(isOpenHabitRecord(done, map)).toBe(true)
    expect(isOpenHabitRecord(series, map)).toBe(false)
    expect(isOpenHabitRecord(plain, map)).toBe(false)
  })

  it('is false for the records of a graduated, completed or plain repeating series', () => {
    for (const s of [{ ...series, habit_graduated_at: 1 }, { ...series, completed_at: 1 }, { ...series, habit: false }]) {
      const r = record('2026-12-08')
      expect(isOpenHabitRecord(r, taskIndexOf([s, r]))).toBe(false)
    }
  })
})

describe('drawsAsHabitRow', () => {
  it('is the open, not graduated habit series only', () => {
    expect(drawsAsHabitRow(series)).toBe(true)
    expect(drawsAsHabitRow({ ...series, habit_graduated_at: 1 })).toBe(false)
    expect(drawsAsHabitRow({ ...series, completed_at: 1 })).toBe(false)
    expect(drawsAsHabitRow(record('2026-12-08', { habit: true }))).toBe(false)
    expect(drawsAsHabitRow(task({ id: 'plain' }))).toBe(false)
  })
})

describe('habitTodayMark', () => {
  it('is kept when today is done, skipped when skipped, else none', () => {
    const moved = { ...series, due: { date: '2026-12-10' } }
    expect(habitTodayMark(series, [series], TODAY)).toBe(null)
    expect(habitTodayMark(moved, [moved, record(TODAY, { completed_at: 1 })], TODAY)).toBe('kept')
    expect(habitTodayMark(moved, [moved, record(TODAY, { completed_at: 1, skipped: true } as Partial<Task>)], TODAY)).toBe('skipped')
  })
})
