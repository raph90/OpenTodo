import { describe, expect, it } from 'vitest'
import { addDaysISO } from './dates'
import { periodDays, periodOf, periodWeeks, planPeriod, stepPeriod, type PlanContext } from './goalPlan'
import type { Task } from './types'

// Weeks start on Monday here; 2026-01-12 is a Monday, and today is Wednesday 2026-01-14.
const monday = (iso: string) => addDaysISO(iso, -((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7))
const noon = (d: string) => Date.parse(`${d}T12:00:00Z`)
const ctx: PlanContext = { today: '2026-01-14', dayOf: (ms) => new Date(ms).toISOString().slice(0, 10) }

let n = 0
const task = (due: string, goals: string[], done?: string, extra: Partial<Task> = {}): Task => ({
  id: `t${++n}`, title: `T${n}`, due: { date: due }, plan_goal_id: goals[0], plan_goal_ids: goals.slice(1),
  completed_at: done ? noon(done) : null, skipped: false, ...extra,
}) as unknown as Task

describe('periodOf and stepPeriod', () => {
  it('a day, a week by its start and a calendar month', () => {
    expect(periodOf('day', '2026-01-14', monday)).toEqual({ from: '2026-01-14', to: '2026-01-14' })
    expect(periodOf('week', '2026-01-14', monday)).toEqual({ from: '2026-01-12', to: '2026-01-18' })
    expect(periodOf('month', '2026-02-10', monday)).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(periodOf('month', '2024-02-10', monday)).toEqual({ from: '2024-02-01', to: '2024-02-29' })
  })
  it('steps back and forward across a year', () => {
    expect(stepPeriod('day', '2026-01-01', -1, monday)).toBe('2025-12-31')
    expect(stepPeriod('week', '2026-01-14', 1, monday)).toBe('2026-01-19')
    expect(stepPeriod('month', '2026-01-31', -1, monday)).toBe('2025-12-01')
    expect(stepPeriod('month', '2025-12-15', 1, monday)).toBe('2026-01-01')
  })
})

describe('planPeriod', () => {
  const week = { from: '2026-01-12', to: '2026-01-18' }

  it('groups by goal in the given order and by day, with kept, counted and to come', () => {
    const gym = task('2026-01-12', ['fit'], '2026-01-12')
    const run = task('2026-01-16', ['fit'])
    const read = task('2026-01-13', ['mind'])
    const outside = task('2026-01-20', ['fit'])
    const v = planPeriod(week, ['mind', 'fit'], [run, gym, read, outside], ctx)
    expect(v.goals.map((g) => [g.goalId, g.items.map((i) => i.task.id), g.kept, g.counted, g.pending])).toEqual([
      ['mind', [read.id], 0, 1, 0],
      ['fit', [gym.id, run.id], 1, 1, 1],
    ])
    expect(v.days.map((d) => [d.date, d.items.map((i) => i.task.id)])).toEqual([
      ['2026-01-12', [gym.id]], ['2026-01-13', [read.id]], ['2026-01-16', [run.id]],
    ])
    expect([v.kept, v.counted, v.pending, v.total]).toEqual([1, 2, 1, 3])
  })

  it('an item on two plans shows under each goal and counts once', () => {
    const run = task('2026-01-13', ['fit', 'sleep'], '2026-01-13')
    const v = planPeriod(week, ['fit', 'sleep'], [run], ctx)
    expect(v.goals.map((g) => [g.goalId, g.kept])).toEqual([['fit', 1], ['sleep', 1]])
    expect(v.days[0].items).toHaveLength(1)
    expect([v.kept, v.counted, v.total]).toEqual([1, 1, 1])
  })

  it('leaves out deleted items, goals not listed and goals with nothing in the period', () => {
    const v = planPeriod(week, ['fit', 'idle'], [task('2026-01-13', ['fit'], undefined, { deleted_at: 1 } as Partial<Task>), task('2026-01-13', ['other'])], ctx)
    expect(v.goals).toEqual([])
    expect(v.total).toBe(0)
  })
})

describe('periodWeeks and periodDays', () => {
  it('cuts a month into its weeks at the month edges', () => {
    expect(periodWeeks({ from: '2026-12-01', to: '2026-12-31' }, monday)).toEqual([
      { from: '2026-12-01', to: '2026-12-06' }, { from: '2026-12-07', to: '2026-12-13' }, { from: '2026-12-14', to: '2026-12-20' },
      { from: '2026-12-21', to: '2026-12-27' }, { from: '2026-12-28', to: '2026-12-31' },
    ])
  })
  it('lists every day of a period', () => {
    expect(periodDays({ from: '2026-12-30', to: '2027-01-02' })).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
  })
})
