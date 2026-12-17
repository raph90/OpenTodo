// Change over time for habits and goals (fork: habit-goal-trends).
import { describe, expect, it } from 'vitest'
import { occurrenceId } from './ids'
import { goalTrends, habitTrends, weeklyHabitRate, trendWindows } from './trends'
import type { Goal, GoalLink, Project, Task } from './types'

const task = (over: Partial<Task>): Task => ({
  id: 'x', title: 'T', description: '', project_id: null, parent_id: null, priority: 4, due: null, labels: [], position: 0,
  created_at: 1, completed_at: null, deleted_at: null, estimate_minutes: null, recurrence: null, series_id: null,
  assignee_id: null, section_id: null, ical_extra: null, _clock: {}, ...over,
} as Task)
const monday = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}
const ms = (iso: string) => new Date(`${iso}T12:00:00`).getTime()

describe('trend windows', () => {
  it('compare this week and month so far with the same days before', () => {
    expect(trendWindows('2026-12-16', monday)).toEqual({
      week: { from: '2026-12-14', to: '2026-12-16', prevFrom: '2026-12-07', prevTo: '2026-12-09' },
      month: { from: '2026-12-01', to: '2026-12-16', prevFrom: '2026-11-01', prevTo: '2026-11-16' },
    })
  })
})

describe('a habit\'s trend', () => {
  const series = task({ id: 'h', habit: true, recurrence: 'every day', due: { date: '2026-12-01' } })
  const rec = (date: string, extra: Partial<Task> = {}) => task({ id: occurrenceId('h', date), series_id: 'h', due: { date }, completed_at: 100, ...extra })
  it('shows Gym going from two to three days a week, with no comparison for a new habit', () => {
    const gym = { ...series, due: { date: '2026-11-01' } }
    const logs = (month: string, count: number) => Array.from({ length: count }, (_, i) => rec(month + String(i+1).padStart(2,'0')))
    const rows = [gym,...logs('2026-11-',8),...logs('2026-12-',12)]
    expect(weeklyHabitRate(gym, rows, '2026-12-26')).toEqual({ now: 3, prev: 2 })
    expect(weeklyHabitRate({ ...gym, created_at: ms('2026-12-16') }, rows, '2026-12-26').prev).toBeNull()
  })
  it('is the kept rate: today counts only once kept, skipped days count for neither', () => {
    const rows = [series, rec('2026-12-14'), rec('2026-12-15'), rec('2026-12-07'), rec('2026-12-09', { skipped: true })]
    const t = habitTrends(series, rows, '2026-12-16', undefined, monday)
    expect(t.week.now).toBe(1)
    expect(t.week.prev).toBe(0.5)
    expect(t.week.delta).toBe(0.5)
    // Not due a day of last month: nothing to compare with.
    expect(t.month.prev).toBeNull()
    expect(t.month.delta).toBeNull()
  })
})

describe('a failed day in a habit\'s trend (habit-failed)', () => {
  const series = task({ id: 'e', habit: true, recurrence: 'every day', due: { date: '2026-12-15' } })
  const rec = (date: string, extra: Partial<Task> = {}) => task({ id: occurrenceId('e', date), series_id: 'e', due: { date }, completed_at: 100, ...extra })
  const lastWeek = [rec('2026-12-07'), rec('2026-12-08')]
  it('a failed Monday reads down 100%', () => {
    const t = habitTrends(series, [series, ...lastWeek, rec('2026-12-14', { skipped: true, failed: true })], '2026-12-15', undefined, monday)
    expect(t.week).toEqual({ now: 0, prev: 1, delta: -1 })
  })
  it('a skipped Monday is excused: nothing due yet, no change', () => {
    const t = habitTrends(series, [series, ...lastWeek, rec('2026-12-14', { skipped: true })], '2026-12-15', undefined, monday)
    expect(t.week.now).toBeNull()
    expect(t.week.delta).toBeNull()
  })
  it('failing today counts at once', () => {
    const t = habitTrends(series, [series, ...lastWeek, rec('2026-12-14'), rec('2026-12-15', { skipped: true, failed: true })], '2026-12-15', undefined, monday)
    expect(t.week.now).toBe(0.5)
  })
})

describe('a habit\'s trend today (review of #68)', () => {
  it('counts an amount part-logged today for neither kept nor due', () => {
    const series = task({ id: 'w', habit: true, recurrence: 'every day', due: { date: '2026-12-14' }, habit_amount: 8 })
    const rows = [series, task({ id: occurrenceId('w', '2026-12-14'), series_id: 'w', due: { date: '2026-12-14' }, completed_at: 100 })]
    const tallies = [{ id: 't', series_id: 'w', date: '2026-12-15', device: 'd', count: 3, created_at: 1, deleted_at: null, _clock: {} }]
    expect(habitTrends(series, rows, '2026-12-15', { tallies }, monday).week.now).toBe(1)
  })
})

describe('a goal\'s trend', () => {
  it('reads progress a week and a month ago from the evidence dated up to then', () => {
    const goal = { id: 'g', title: 'Ship', start_date: '2026-10-01', target_date: '2027-03-01', parent_id: null, counts_towards_parent: false, metric_kind: '', metric_window_weeks: 0, done_at: 0, deleted_at: null } as unknown as Goal
    const link = { id: 'l', goal_id: 'g', target_kind: 'project', target_id: 'p1', weight: 1, position: 0, created_at: 1, deleted_at: null, _clock: {} } as GoalLink
    const tasks = [
      task({ id: 'a', project_id: 'p1', created_at: ms('2026-10-02'), completed_at: ms('2026-11-01') }),
      task({ id: 'b', project_id: 'p1', created_at: ms('2026-10-02'), completed_at: ms('2026-12-15') }),
      task({ id: 'c', project_id: 'p1', created_at: ms('2026-10-02') }),
      task({ id: 'd', project_id: 'p1', created_at: ms('2026-12-12'), completed_at: ms('2026-12-12') }),
    ]
    const ctx = { goals: [goal], links: [link], entries: [], tasks, projects: [{ id: 'p1', deleted_at: null } as Project], labels: [] }
    const t = goalTrends(goal, ctx, '2026-12-16')
    expect(t.week.now).toBe(0.75)
    expect(t.week.prev).toBeCloseTo(1 / 3)
    expect(t.month.prev).toBeCloseTo(1 / 3)
    expect(t.week.delta).toBeCloseTo(0.75 - 1 / 3)
    const direct = goalTrends(goal, { ...ctx, tasks: [], directTasks: new Map(tasks.map((x) => [x.id, x])),
      links: tasks.map((x) => ({ ...link, id: x.id, target_kind: 'task', target_id: x.id })),
    }, '2026-12-16')
    expect(direct).toEqual(t)
  })
  it('has nothing to compare before the goal began', () => {
    const goal = { id: 'g', title: 'New', start_date: '2026-12-12', target_date: null, parent_id: null, metric_kind: '', metric_window_weeks: 0, done_at: 0, deleted_at: null } as unknown as Goal
    const t = goalTrends(goal, { goals: [goal], links: [], entries: [], tasks: [], projects: [], labels: [] }, '2026-12-16')
    expect(t.week.prev).toBeNull()
    expect(t.month.prev).toBeNull()
  })
  it('leaves out subgoals made later, and reads a goal done today as open before (review of #68)', () => {
    const base = { start_date: '2026-10-01', target_date: null, counts_towards_parent: true, metric_kind: '', metric_window_weeks: 0, deleted_at: null }
    const parent = { ...base, id: 'p', title: 'Parent', parent_id: null, done_at: 0, created_at: ms('2026-10-01') } as unknown as Goal
    const old = { ...base, id: 'a', title: 'Old', parent_id: 'p', done_at: ms('2026-11-01'), created_at: ms('2026-10-02') } as unknown as Goal
    const fresh = { ...base, id: 'b', title: 'Fresh', parent_id: 'p', done_at: ms('2026-12-16'), created_at: ms('2026-12-16') } as unknown as Goal
    const ctx = { goals: [parent, old, fresh], links: [], entries: [], tasks: [], projects: [], labels: [] }
    const t = goalTrends(parent, ctx, '2026-12-16')
    expect(t.week.prev).toBe(1)
    expect(t.week.delta).toBe(0)
    const solo = { ...base, id: 's', title: 'Solo', parent_id: null, done_at: ms('2026-12-16'), created_at: ms('2026-10-01') } as unknown as Goal
    const s2 = goalTrends(solo, { ...ctx, goals: [solo] }, '2026-12-16')
    expect(s2.week.now).toBe(1)
    expect(s2.week.prev).toBe(0)
  })
})
