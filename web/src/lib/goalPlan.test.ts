import { describe, expect, it } from 'vitest'
import { addDaysISO } from './dates'
import { checkInMark, goalPlan, planGoals, planMonths, planPeriod, planScore, planStatus, planTasks, withGoal, withoutGoal, type PlanContext, type PlanWeek } from './goalPlan'
import { occurrenceId } from './ids'
import type { Task } from './types'
import vectors from './goalPlan.vectors.json'

type VTask = { due?: string; completed?: string; skipped?: boolean; slipped?: boolean; record?: boolean; habit?: boolean }
const noon = (d: string) => Date.parse(`${d}T12:00:00Z`)
const ctx: PlanContext = { today: vectors.today, dayOf: (ms) => new Date(ms).toISOString().slice(0, 10), away: vectors.away, habits: new Set(['gym']) }
// Weeks start on Monday here; 2026-01-12 is a Monday.
const monday = (iso: string) => addDaysISO(iso, -((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7))

let n = 0
function task(v: VTask, extra: Partial<Task> = {}): Task {
  const series = v.habit ? 'gym' : 'chores'
  const id = v.record && v.due ? occurrenceId(series, v.due) : `t${++n}`
  return {
    id, title: 'x', plan_goal_id: 'g', due: v.due ? { date: v.due } : null,
    completed_at: v.completed ? noon(v.completed) : null, skipped: !!v.skipped, slipped: !!v.slipped,
    ...(v.record && v.due ? { series_id: series, occurrence_date: v.due } : {}), ...extra,
  } as unknown as Task
}

describe('planStatus (goalPlan.vectors.json)', () => {
  for (const c of vectors.cases) {
    it(c.name, () => expect(planStatus(task(c.task as VTask), ctx)).toBe(c.status))
  }
})

describe('the plan', () => {
  it('counts a shared descendant once per ancestor and once across the Plan tab', () => {
    const parents = new Map([['run', ['race', 'fitness']], ['race', ['health']], ['fitness', ['health']]])
    const item = task({ due: ctx.today, completed: ctx.today }, { plan_goal_id: 'run', plan_goal_ids: ['fitness'] })
    const ids = ['health', 'race', 'fitness', 'run']
    const view = planPeriod({ from: ctx.today, to: ctx.today }, ids, [item], { ...ctx, parents })
    expect(view.goals.map((g) => [g.goalId, g.kept])).toEqual(ids.map((id) => [id, 1]))
    expect(view.total).toBe(1)
    expect(planTasks('health', [item], parents)).toEqual([item])
    parents.set('run', ['fitness'])
    expect(planTasks('race', [item], parents)).toEqual([])
    expect(planGoals(item)).toEqual(['run', 'fitness'])
  })

  it('scores kept over everything planned, nothing while nothing is planned', () => {
    expect(planScore(['kept', 'missed', 'pending', 'excluded', 'kept'])).toBe(50)
    expect(planScore(['pending'])).toBe(0)
    expect(planScore(['excluded'])).toBeNull()
    expect(planScore([])).toBeNull()
  })

  it('runs in weeks from this week to the end date, every day listed', () => {
    const plan = goalPlan('2026-01-31', [], ctx, monday)
    expect(plan.weeks.map((w) => w.start)).toEqual(['2026-01-12', '2026-01-19', '2026-01-26'])
    expect(plan.weeks[0].days).toHaveLength(7)
    expect(plan.score).toBeNull()
  })

  it('starts at the earliest item, scores each week, and keeps items after the end and without a day apart', () => {
    const tasks = [task({ due: '2026-01-06', completed: '2026-01-06' }), task({ due: '2026-01-13' }), task({ due: '2026-01-15' }), task({ due: '2026-02-10' }), task({})]
    const plan = goalPlan('2026-01-20', tasks, ctx, monday)
    expect(plan.weeks.map((w) => [w.n, w.start, w.kept, w.counted, w.score])).toEqual([
      [1, '2026-01-05', 1, 1, 100], [2, '2026-01-12', 0, 2, 0], [3, '2026-01-19', 0, 0, null],
    ])
    expect(plan.after.map((i) => i.day)).toEqual(['2026-02-10'])
    expect(plan.noDay).toHaveLength(1)
    expect([plan.kept, plan.counted, plan.score]).toEqual([1, 4, 25])
  })
})

describe('planMonths (goal-plan-months)', () => {
  const week = (n: number, start: string, end: string, kept: number, counted: number): PlanWeek =>
    ({ n, start, end, days: [], circles: [], sector: [], kept, counted, score: counted ? Math.round((kept / counted) * 100) : null })

  it('sums each month over its weeks, unequal counts included; a week crossing months counts in the month it starts in', () => {
    const weeks = [
      week(1, '2027-01-21', '2027-01-27', 1, 1),
      // January 28 to February 3 crosses into February: counted in January, the month it starts in.
      week(2, '2027-01-28', '2027-02-03', 2, 3),
      week(3, '2027-02-04', '2027-02-10', 1, 4),
      week(4, '2027-02-11', '2027-02-17', 0, 0),
      week(5, '2027-03-04', '2027-03-10', 0, 0),
    ]
    const months = planMonths(weeks)
    expect(months.map((m) => [m.month, m.weeks.map((w) => w.n), m.kept, m.counted, m.score])).toEqual([
      ['2027-01', [1, 2], 3, 4, 75],
      ['2027-02', [3, 4], 1, 4, 25],
      // Nothing counted: no score.
      ['2027-03', [5], 0, 0, null],
    ])
    // Rounded: 2 of 3 is 67.
    expect(planMonths([week(1, '2027-04-05', '2027-04-11', 2, 3)])[0].score).toBe(67)
  })
})

describe('several goals (goal-plan-goals)', () => {
  it('lists plan_goal_id first, then the others, each once, and moves the next goal up when the first is taken off', () => {
    expect(planGoals({ plan_goal_id: null, plan_goal_ids: ['x'] })).toEqual([])
    expect(planGoals({ plan_goal_id: 'a', plan_goal_ids: ['b', 'a', 'b'] })).toEqual(['a', 'b'])
    expect(withGoal({ plan_goal_id: null }, 'a')).toEqual({ plan_goal_id: 'a', plan_goal_ids: [] })
    expect(withGoal({ plan_goal_id: 'a', plan_goal_ids: [] }, 'b')).toEqual({ plan_goal_ids: ['b'] })
    expect(withGoal({ plan_goal_id: 'a', plan_goal_ids: ['b'] }, 'b')).toEqual({})
    expect(withoutGoal({ plan_goal_id: 'a', plan_goal_ids: ['b', 'c'] }, 'a')).toEqual({ plan_goal_id: 'b', plan_goal_ids: ['c'] })
    expect(withoutGoal({ plan_goal_id: 'a', plan_goal_ids: ['b'] }, 'b')).toEqual({ plan_goal_id: 'a', plan_goal_ids: [] })
    const t = { id: 't', plan_goal_id: 'a', plan_goal_ids: ['b'], deleted_at: null } as unknown as Task
    expect(planTasks('b', [t])).toEqual([t])
  })
})

describe('checkInMark (goal-plan-check-ins)', () => {
  const day = '2026-01-14'
  const rec = (extra: Partial<Task>) => task({ due: day, record: true, habit: true }, extra)
  it('excuses an Avoid skip but not a failure with a compatibility skip flag', () => {
    const avoid = { ...ctx, today: day, avoid: new Set(['gym']) }
    const skip = rec({ completed_at: noon(day), skipped: true })
    expect(planStatus(skip, avoid)).toBe('excluded')
    expect(planStatus(rec({}), avoid)).toBe('kept')
    expect(planStatus({ ...skip, failed: true }, avoid)).toBe('missed')
    expect(checkInMark({ ...skip, failed: true }, avoid)).toBe('slipped')
  })
  it('reads a habit check-in\'s day as its own screens do', () => {
    expect(checkInMark(rec({}), ctx)).toBe('open')
    expect(checkInMark(rec({ completed_at: noon(day) }), ctx)).toBe('done')
    expect(checkInMark(rec({ completed_at: noon(day), tiny: true }), ctx)).toBe('tiny')
    expect(checkInMark(rec({ completed_at: noon(day), skipped: true }), ctx)).toBe('skipped')
    expect(checkInMark(rec({ completed_at: noon(day), skipped: true, failed: true }), ctx)).toBe('failed')
    expect(checkInMark(rec({ completed_at: noon(day), slipped: true }), ctx)).toBe('slipped')
  })
  it('is null for anything but a habit\'s check-in', () => {
    expect(checkInMark(task({ due: day }), ctx)).toBeNull()
    expect(checkInMark(task({ due: day, record: true }), ctx)).toBeNull()
  })
})
