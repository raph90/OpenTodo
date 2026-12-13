import { goalRatings } from './goalRatings'
import { occurrenceId } from './ids'
import { goalDetail } from './goalHistory'
import { describe, expect, it } from 'vitest'
import { goalChart } from './goalChart'
import { evaluateGoal, periodWindow, scoreMetricForGoal, scoreTasksForGoal } from './goals'
import { planSubGoalDateClamps } from './goalActions'
import { goalsEnabled } from './goalPrefs'
import type { Goal, GoalLink, GoalMetricEntry, Project, Task } from './types'

const mkGoal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g1', title: 'Half marathon', start_date: '2026-01-01', target_date: '2026-06-30',
  parent_id: null, counts_towards_parent: false, pinned_to_today: false,
  color: '', icon: null, metric_kind: '', metric_start: null, metric_target: null,
  metric_unit: '', metric_direction: '', metric_window_weeks: 0,
  done_at: 0, position: 0, created_at: 1, deleted_at: null, _clock: {}, ...over,
})

const mkTask = (over: Partial<Task> = {}): Task => ({
  id: 't1', title: 'Task', description: '', project_id: 'p1', section_id: null, parent_id: null,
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

describe('goals scoring & actions', () => {
  it('goalsEnabled treats only "on" as enabled', () => {
    expect(goalsEnabled({ goals: 'on' })).toBe(true)
    expect(goalsEnabled({ goals: '' })).toBe(false)
    expect(goalsEnabled({ goals: 'future-value' })).toBe(false)
  })

  it('scores project tasks as completed / (completed + open)', () => {
    const tasks = [
      mkTask({ id: 't1', project_id: 'p1', completed_at: 100 }),
      mkTask({ id: 't2', project_id: 'p1', completed_at: null }),
      mkTask({ id: 't3', project_id: 'p1', completed_at: null }),
    ]
    const r = scoreTasksForGoal(tasks, (t) => t.project_id === 'p1')
    expect(r.done).toBe(1)
    expect(r.total).toBe(3)
    expect(r.score).toBeCloseTo(1 / 3)
  })

  it('scores total and latest metrics in both directions', () => {
    const savings = mkGoal({ metric_kind: 'total', metric_start: 0, metric_target: 1000, metric_unit: 'EUR' })
    const entries: GoalMetricEntry[] = [
      { id: 'e1', goal_id: 'g1', date: '2026-02-01', value: 400, note: '', position: 0, created_at: 1, deleted_at: null, _clock: {} },
      { id: 'e2', goal_id: 'g1', date: '2026-03-01', value: 350, note: '', position: 0, created_at: 2, deleted_at: null, _clock: {} },
    ]
    expect(scoreMetricForGoal(savings, entries, '2026-01-01', '2026-06-30').score).toBeCloseTo(0.75)

    const weight = mkGoal({ metric_kind: 'latest', metric_start: 90, metric_target: 80, metric_unit: 'kg' })
    const wEntries: GoalMetricEntry[] = [
      { id: 'w1', goal_id: 'g1', date: '2026-02-01', value: 85, note: '', position: 0, created_at: 1, deleted_at: null, _clock: {} },
    ]
    expect(scoreMetricForGoal(weight, wEntries, '2026-01-01', '2026-06-30').score).toBeCloseTo(0.5)
  })

  it('computes weighted average with sub-goals and clamps sub-goal dates', () => {
    const parent = mkGoal({ id: 'p', start_date: '2026-01-01', target_date: '2026-06-30' })
    const child = mkGoal({ id: 'c', parent_id: 'p', counts_towards_parent: true, done_at: 100, start_date: '2026-01-01', target_date: '2026-06-30' })
    const proj = { id: 'p1', name: 'Training', deleted_at: null } as Project
    const links: GoalLink[] = [
      { id: 'l1', goal_id: 'p', target_kind: 'project', target_id: 'p1', weight: 2, position: 0, created_at: 1, deleted_at: null, _clock: {} },
    ]
    const tasks = [
      mkTask({ id: 't1', project_id: 'p1', completed_at: 100 }),
      mkTask({ id: 't2', project_id: 'p1', completed_at: null }),
    ]
    // project = 0.5 (weight 2), child = 1.0 (weight 1) -> (1.0 + 1.0) / 3 = 0.6667
    const ev = evaluateGoal(parent, { goals: [parent, child], links, entries: [], tasks, projects: [proj], labels: [] }, 'whole', '2026-04-01')
    expect(ev.progress).toBeCloseTo(2 / 3)
    expect(ev.onPace).toBe(true)

    const weight = { ...links[0], id: 'w', target_kind: 'subgoal', target_id: 'c', weight: 3 }
    const ctx = { goals: [parent, child], links: [...links, weight], entries: [], tasks, projects: [proj], labels: [] }
    const weighted = evaluateGoal(parent, ctx, 'whole', '2026-04-01')
    expect(weighted.items).toHaveLength(2)
    expect(weighted.progress).toBeCloseTo(4 / 5)
    expect(evaluateGoal(parent, { ...ctx, goals: [parent, { ...child, counts_towards_parent: false }] }).progress).toBe(0.5)
    expect(evaluateGoal(parent, { ...ctx, goals: [parent, { ...child, parent_id: 'other' }] }).progress).toBe(0.5)
    expect(evaluateGoal(parent, { ...ctx, links: [...links, { ...weight, deleted_at: 1 }] }).progress).toBeCloseTo(2 / 3)

    const clamps = planSubGoalDateClamps('p', '2026-02-01', '2026-05-01', [parent, child])
    expect(clamps).toEqual([{ entity: 'goal', entityId: 'c', patch: { start_date: '2026-02-01', target_date: '2026-05-01' } }])
  })

  it('periodWindow clamps month window inside goal dates', () => {
    const g = mkGoal({ start_date: '2026-03-10', target_date: '2026-03-20' })
    expect(periodWindow(g, 'month', '2026-03-15')).toEqual({ start: '2026-03-10', end: '2026-03-20' })
  })
})

const entry = (date: string, value: number, created_at = 1): GoalMetricEntry => ({
  id: `e-${date}-${created_at}`, goal_id: 'g1', date, value, note: '', position: 0, created_at, deleted_at: null, _clock: {},
})
const win = (g: Goal, today: string, progress = 0) => {
  const w = periodWindow(g, 'whole', today)
  return { progress, windowStart: w.start, windowEnd: w.end }
}

describe('goalChart: the progress chart against its target line', () => {
  it('keeps the calendar axis independent of the scoring window and target date', () => {
    const today = '2026-03-15'
    const g = mkGoal({ start_date: '2026-03-10', target_date: '2026-03-20' })
    const chart = goalChart(g, [], win(g, today, 0.5), today, 'month')
    expect(chart).toMatchObject({ start: '2026-03-01', end: '2026-03-31', targetDate: '2026-03-20' })
    expect(chart.target.map((p) => p.date)).toEqual(['2026-03-10', '2026-03-20'])
    expect(chart.status.pace).toBe(50)
  })

  it('keeps entries outside the current week off an ongoing chart across New Year', () => {
    const today = '2026-01-02'
    const g = mkGoal({ start_date: '2025-01-01', target_date: null, metric_kind: 'total', metric_target: 10 })
    const ev = evaluateGoal(g, { goals: [g], entries: [], links: [], tasks: [], labels: [], projects: [] }, 'week', today)
    const chart = goalChart(g, [entry('2025-12-28', 1), entry(today, 3), entry('2026-01-05', 4)], ev, today, 'week')
    expect(chart).toMatchObject({ start: '2025-12-29', end: '2026-01-04', status: { now: 3 } })
    expect(chart.target[1].date).toBe('2026-01-04')
  })

  it('does not pin a future goal to the edge of this month', () => {
    const g = mkGoal({ start_date: '2026-05-01' })
    const chart = goalChart(g, [], win(g, '2026-04-15'), '2026-04-15', 'month')
    expect(chart).toMatchObject({ start: '2026-04-01', end: '2026-04-30', actual: [], target: [] })
  })

  it('latest: real entries against a straight line from start to target, lower is better', () => {
    const g = mkGoal({ start_date: '2026-01-01', target_date: '2026-03-01', metric_kind: 'latest', metric_start: 90, metric_target: 80, metric_unit: 'kg' })
    const entries = [entry('2026-01-01', 90), entry('2026-01-15', 89), entry('2026-01-15', 88, 2), entry('2026-02-01', 86), entry('2026-04-01', 70)]
    const c = goalChart(g, entries, win(g, '2026-02-01'), '2026-02-01')
    expect(c).toMatchObject({ start: '2026-01-01', end: '2026-03-01', today: '2026-02-01', unit: 'kg', percent: false, targetValue: 80, targetDate: '2026-03-01' })
    expect(c.target).toEqual([{ date: '2026-01-01', value: 90 }, { date: '2026-03-01', value: 80 }])
    // One point a day (the last entry of the day), nothing outside the window, no synthetic ramp.
    expect(c.actual).toEqual([{ date: '2026-01-01', value: 90 }, { date: '2026-01-15', value: 88 }, { date: '2026-02-01', value: 86 }])
    expect(c.status.now).toBe(86)
    expect(c.status.pace).toBeCloseTo(90 - (10 * 31) / 59)
    expect(c.status.state).toBe('behind')
    expect(c.status.delta).toBeCloseTo(86 - (90 - (10 * 31) / 59))
    expect(c.yMin).toBeLessThanOrEqual(80)
    expect(c.yMax).toBeGreaterThanOrEqual(90)
    expect(c.ticks[0]).toBe(c.yMin)
    expect(c.ticks[c.ticks.length - 1]).toBe(c.yMax)
    expect(c.ticks.length).toBeGreaterThanOrEqual(3)
    expect(c.ticks.length).toBeLessThanOrEqual(7)
  })

  it('total: a running sum from zero against a cumulative line', () => {
    const g = mkGoal({ metric_kind: 'total', metric_start: 0, metric_target: 1000, metric_unit: 'EUR' })
    const c = goalChart(g, [entry('2026-02-01', 400), entry('2026-03-01', 350)], win(g, '2026-04-01'), '2026-04-01')
    expect(c.target).toEqual([{ date: '2026-01-01', value: 0 }, { date: '2026-06-30', value: 1000 }])
    expect(c.actual).toEqual([{ date: '2026-01-01', value: 0 }, { date: '2026-02-01', value: 400 }, { date: '2026-03-01', value: 750 }])
    expect(c.status.pace).toBeCloseTo((1000 * 90) / 180)
    expect(c.status.state).toBe('ahead')
    expect(c.yMin).toBe(0)
    expect(c.yMax).toBeGreaterThanOrEqual(1000)
  })

  it.each(['latest', 'milestone', 'total'] as const)('clips %s to December without moving the February deadline', (metric_kind) => {
    const g = mkGoal({ metric_kind, start_date: '2026-12-01', target_date: '2027-02-28', metric_start: 60, metric_target: 90 })
    const today = '2026-12-13'
    const ctx = { goals: [g], entries: [entry(today, 65)], links: [], tasks: [], labels: [], projects: [] }
    for (const period of ['month', 'year', 'quarter', 'week', 'whole'] as const) {
      const ev = evaluateGoal(g, ctx, period, today)
      const chart = goalChart(g, ctx.entries, ev, today, period)
      expect(ev.expectedPace).toBeCloseTo(12 / 89)
      expect(chart.targetValue).toBeCloseTo(period === 'whole' ? 90 : 60 + 30 * (period === 'week' ? 12 : 30) / 89)
      expect(chart.status.pace).toBeCloseTo(60 + 30 * ev.expectedPace)
    }
  })

  it.each(['latest', 'total'] as const)('carries December %s into January without plotting outside the axis', (metric_kind) => {
    const g = mkGoal({ metric_kind, start_date: '2026-12-01', target_date: '2027-02-28', metric_start: 60, metric_target: 90 })
    const today = '2027-01-02'
    const ctx = { goals: [g], entries: [entry('2026-12-31', 75)], links: [], tasks: [], labels: [], projects: [] }
    const ev = evaluateGoal(g, ctx, 'month', today)
    expect(ev.progress).toBe(0.5)
    expect(ev.onPace).toBe(true)
    const chart = goalChart(g, ctx.entries, ev, today, 'month')
    expect(chart.status.now).toBe(75)
    expect(chart.actual.every((p) => p.date >= '2027-01-01')).toBe(true)
    ctx.entries.push(entry(today, metric_kind === 'total' ? 5 : 80))
    const updated = evaluateGoal(g, ctx, 'month', today)
    expect(goalChart(g, ctx.entries, updated, today, 'month').actual.at(-1)?.value).toBe(80)
  })

  it('running_average: individual logs with a separate mean against the target', () => {
    const g = mkGoal({ metric_kind: 'running_average', metric_target: 10000, metric_unit: 'steps', metric_direction: 'above' })
    const entries = [entry('2026-01-05', 8000), entry('2026-01-07', 12000), entry('2026-01-13', 9000)]
    const c = goalChart(g, entries, win(g, '2026-01-14'), '2026-01-14')
    expect(c.target).toEqual([{ date: '2026-01-01', value: 10000 }, { date: '2026-06-30', value: 10000 }])
    expect(c.actual.map((p) => p.value)).toEqual([8000, 12000, 9000])
    expect(c.mean).toBeCloseTo(29000 / 3)
    expect(c.status).toMatchObject({ now: c.mean, pace: 10000, state: 'behind' })
    expect(c.level).toBe(true)
    // Beating a level target is on target, not ahead of a pace.
    expect(goalChart(g, [entry('2026-01-13', 12000)], win(g, '2026-01-14'), '2026-01-14').status.state).toBe('on')
  })

  it('no target date: start to today or the last entry, a level target line', () => {
    const g = mkGoal({ start_date: '2026-01-01', target_date: null, metric_kind: 'latest', metric_start: 90, metric_target: 80, metric_unit: 'kg' })
    const c = goalChart(g, [entry('2026-01-10', 84), entry('2026-02-12', 81)], win(g, '2026-02-10'), '2026-02-10')
    expect(c.start).toBe('2026-01-01')
    expect(c.end).toBe('2026-02-12')
    expect(c.targetDate).toBeNull()
    expect(c.target).toEqual([{ date: '2026-01-01', value: 80 }, { date: '2026-02-12', value: 80 }])
    expect(c.actual.map((p) => p.value)).toEqual([84, 81])
    expect(c.status.state).toBe('behind')
  })

  it('measures linked progress against a level target without rescaling it', () => {
    const goal = mkGoal({ success_percent: 80 })
    const children = Array.from({ length: 5 }, (_, i) => mkGoal({
      id: String(i), parent_id: goal.id, counts_towards_parent: true, done_at: i < 4 ? 1 : 0,
    }))
    const ctx = { goals: [goal, ...children], links: [], tasks: [], entries: [], labels: [], projects: [] }
    const today = '2026-03-10'
    const ev = evaluateGoal(goal, ctx, 'whole', today)
    expect(ev).toMatchObject({ progress: 0.8, expectedPace: 0.8, onPace: true })
    const chart = goalChart(goal, [], ev, today)
    expect(chart.target.map((p) => p.value)).toEqual([80, 80])
    expect(chart).toMatchObject({ level: true, targetValue: 80, targetDate: null, status: { state: 'reached', now: 80 } })
    const ongoing = { ...goal, target_date: null, success_percent: 90 }
    const below = evaluateGoal(ongoing, ctx, 'month', today)
    expect(below.onPace).toBe(false)
    expect(goalChart(ongoing, [], below, today, 'month').status).toMatchObject({ state: 'behind', delta: -10 })
    const manual = { ...goal, metric_kind: 'latest', metric_target: 10 }
    expect(goalChart(manual, [], win(manual, today), today).targetValue).toBe(10)
    expect(evaluateGoal(manual, ctx, 'whole', today).expectedPace).toBeLessThan(0.5)
  })

  it('credits a child relative to its success target without inflating the child score', () => {
    const parent = mkGoal({ id: 'health', target_date: null })
    const child = mkGoal({ parent_id: parent.id, counts_towards_parent: true, success_percent: 80 })
    const leaves = Array.from({ length: 5 }, (_, i) => mkGoal({ id: String(i), parent_id: child.id, counts_towards_parent: true, done_at: i < 2 ? 1 : 0 }))
    const ctx = { goals: [parent, child, ...leaves], entries: [], links: [], tasks: [], labels: [], projects: [] }
    expect(evaluateGoal(child, ctx).progress).toBe(0.4)
    expect(evaluateGoal(parent, ctx).progress).toBe(0.5)
    leaves[2].done_at = leaves[3].done_at = 1
    expect(evaluateGoal(parent, ctx).progress).toBe(1)
    leaves[4].done_at = 1
    expect(evaluateGoal(parent, ctx).items[0].score).toBe(1)
  })

  it('keeps dated lifts across weeks and counts a late personal best until corrected', () => {
    const parent = mkGoal({ id: 'health', target_date: null })
    const lift = mkGoal({ parent_id: parent.id, counts_towards_parent: true, metric_kind: 'milestone', metric_start: 60, metric_target: 90 })
    const ctx = { goals: [parent, lift], entries: [entry('2026-03-10', 75)], links: [], tasks: [], labels: [], projects: [] }
    const today = '2026-08-15'
    const progress = () => evaluateGoal(parent, ctx, 'week', today).progress
    expect(progress()).toBe(0.5)
    ctx.entries.push(entry('2026-07-01', 90), entry('2026-07-10', 81))
    expect(progress()).toBe(1)
    const ev = evaluateGoal(lift, ctx, 'whole', today)
    const chart = goalChart(lift, ctx.entries, ev, today)
    expect(chart.status).toMatchObject({ now: 90, state: 'reached' })
    expect(chart.targetDate).toBe('2026-06-30')
    expect(chart.end >= '2026-07-10').toBe(true)
    const week = goalChart(lift, ctx.entries, evaluateGoal(lift, ctx, 'week', today), today, 'week')
    expect(week.milestone).toBe(true)
    expect(week.target).toEqual([{ date: week.start, value: 90 }, { date: week.end, value: 90 }])
    lift.metric_kind = 'latest'
    expect(progress()).toBeCloseTo(0.7)
    lift.metric_kind = 'milestone'
    ctx.entries[1].deleted_at = 1
    expect(progress()).toBeCloseTo(0.7)
    lift.metric_start = 90
    lift.metric_target = 60
    expect(progress()).toBe(0.5)
  })

  it('non-metric: progress today from 0 at the start, against 0 to 100% across the window', () => {
    const g = mkGoal()
    const c = goalChart(g, [], win(g, '2026-04-01', 0.4), '2026-04-01')
    expect(c).toMatchObject({ percent: true, unit: '%', yMin: 0, yMax: 100, targetValue: 100, targetDate: '2026-06-30' })
    expect(c.target).toEqual([{ date: '2026-01-01', value: 0 }, { date: '2026-06-30', value: 100 }])
    expect(c.actual).toEqual([{ date: '2026-01-01', value: 0 }, { date: '2026-04-01', value: 40 }])
    expect(c.status).toMatchObject({ now: 40, pace: 50, state: 'behind', delta: -10 })
    expect(c.level).toBe(false)
  })

  it('started today: a week-wide window, one point now, and a level 100% line without a target date', () => {
    const g = mkGoal({ start_date: '2026-04-01', target_date: null })
    const c = goalChart(g, [], win(g, '2026-04-01', 0.25), '2026-04-01')
    expect(c.start).toBe('2026-04-01')
    expect(c.end).toBe('2026-04-07')
    expect(c.today).toBe('2026-04-01')
    expect(c.actual).toEqual([{ date: '2026-04-01', value: 25 }])
    expect(c.target).toEqual([{ date: '2026-04-01', value: 100 }, { date: '2026-04-07', value: 100 }])
    expect(c.level).toBe(true)
  })

  it('says on pace within a hair, and empty with no entries', () => {
    const g = mkGoal({ start_date: '2026-01-01', target_date: '2026-01-11', metric_kind: 'latest', metric_start: 0, metric_target: 10 })
    expect(goalChart(g, [entry('2026-01-06', 5)], win(g, '2026-01-06'), '2026-01-06').status.state).toBe('on')
    expect(goalChart(g, [entry('2026-01-06', 10)], win(g, '2026-01-06'), '2026-01-06').status.state).toBe('reached')
    expect(goalChart(g, [], win(g, '2026-01-06'), '2026-01-06').status).toMatchObject({ now: null, state: 'empty' })
    // A goal that ended: the today marker is off the window, pace is the target.
    const past = goalChart(g, [entry('2026-01-06', 5)], win(g, '2026-02-01'), '2026-02-01')
    expect(past.today).toBeNull()
    expect(past.status.pace).toBe(10)
  })

  it('a finished goal reads like the Pace card: on pace, or reached when the target is met', () => {
    const g = mkGoal({ start_date: '2026-01-01', target_date: '2026-03-01', metric_kind: 'latest', metric_start: 90, metric_target: 80, metric_unit: 'kg', done_at: 5 })
    const missed = goalChart(g, [entry('2026-02-01', 86)], win(g, '2026-02-01'), '2026-02-01')
    expect(missed.status.state).toBe('on')
    const met = goalChart(g, [entry('2026-02-01', 79)], win(g, '2026-02-01'), '2026-02-01')
    expect(met.status.state).toBe('reached')
    // Done after the end date, short of the target: still on pace, as the card says.
    expect(goalChart(g, [entry('2026-02-01', 86)], win(g, '2026-04-01'), '2026-04-01').status.state).toBe('on')
    // Not done: the same readings are behind.
    const open = { ...g, done_at: 0 }
    expect(goalChart(open, [entry('2026-02-01', 86)], win(open, '2026-02-01'), '2026-02-01').status.state).toBe('behind')
  })

  it('an ended goal that is not done is judged against its target', () => {
    const g = mkGoal({ start_date: '2026-01-01', target_date: '2026-03-01', metric_kind: 'latest', metric_start: 90, metric_target: 80, metric_unit: 'kg' })
    const c = goalChart(g, [entry('2026-02-20', 85)], win(g, '2026-04-01'), '2026-04-01')
    expect(c.today).toBeNull()
    expect(c.status).toMatchObject({ now: 85, pace: 80, delta: 5, state: 'behind' })
  })

  it('a one-day goal is due at the target on that day', () => {
    const g = mkGoal({ start_date: '2026-04-01', target_date: '2026-04-01' })
    const c = goalChart(g, [], win(g, '2026-04-01', 0.4), '2026-04-01')
    expect(c.status).toMatchObject({ now: 40, pace: 100, state: 'behind' })
    const m = mkGoal({ start_date: '2026-04-01', target_date: '2026-04-01', metric_kind: 'latest', metric_start: 90, metric_target: 80, metric_unit: 'kg' })
    expect(goalChart(m, [entry('2026-04-01', 85)], win(m, '2026-04-01'), '2026-04-01').status.pace).toBe(80)
  })
})

it('does not credit February entries to an ordinary goal that ended in January', () => {
  const g = mkGoal({ metric_kind: 'latest', start_date: '2026-01-01', target_date: '2026-01-31', metric_start: 60, metric_target: 90 })
  const ctx = { goals: [g], entries: [entry('2026-01-30', 75), entry('2026-02-01', 90)], links: [], tasks: [], labels: [], projects: [] }
  expect(evaluateGoal(g, ctx, 'month', '2026-03-10').progress).toBe(0.5)
})

describe('ongoing goal calculation', () => {
  const parent = mkGoal({ id: 'food', target_date: null })
  const rating = mkGoal({ metric_kind: 'average', metric_target: 10, parent_id: 'food', counts_towards_parent: true, target_date: null })
  const link: GoalLink = { id: 'fruit', goal_id: 'food', target_kind: 'habit', target_id: 't1', weight: 2, position: 0, created_at: 1, deleted_at: null, _clock: {} }
  const tasks = [
    mkTask({ habit: true, recurrence: 'every day', due: { date: '2026-01-02' } }),
    mkTask({ id: occurrenceId('t1', '2026-01-01'), series_id: 't1', due: { date: '2026-01-01' }, completed_at: 100 }),
  ]
  const ctx = { tasks, links: [link], goals: [parent, rating], projects: [], labels: [], entries: [entry('2026-01-02', 7), entry('2026-01-03', 9)] }

  it('uses the same weights and closed habit days for the trend and calculation', () => {
    const ev = goalDetail(parent, ctx, 'whole', '2026-01-03')
    expect(ev.items[0].detail).toBe('1/2')
    expect(ev.items[1].average).toEqual({ count: 2, detail: '8 / 10' })
    expect(ev.history?.map((p) => p.date)).toEqual(['2026-01-02', '2026-01-03'])
    expect(ev.history?.[0].value).toBeCloseTo(90)
    expect(ev.progress).toBeCloseTo(0.6)
    expect(goalChart(parent, [], ev, '2026-01-03').actual.at(-1)?.value).toBeCloseTo(60)
  })

  it('averages only live readings in the selected period, including multiple logs on one day', () => {
    const entries = [...ctx.entries, entry('2026-02-01', 10), entry('2026-02-01', 8, 2), { ...entry('2026-02-02', 0), deleted_at: 1 }]
    const ev = goalDetail(rating, { ...ctx, entries }, 'month', '2026-02-04')
    expect(ev.progress).toBeCloseTo(0.9)
    expect(goalChart(rating, entries, ev, '2026-02-04', 'month').mean).toBe(9)
    expect(goalDetail(rating, ctx, 'month', '2026-02-04').progress).toBe(0)
  })
})

describe('daily ratings from habits', () => {
  const food = mkGoal({ metric_kind: 'daily_rating', metric_start: 5, metric_target: 10, target_date: null })
  const sleep = { ...food, id: 'sleep' }
  const today = '2026-01-05'
  const habit = (id: string) => mkTask({ id, title: id, habit: true, recurrence: 'every day', due: { date: today } })
  const done = (id: string, date: string) => mkTask({ id: occurrenceId(id, date), series_id: id, due: { date }, completed_at: 100 })
  const rule = (target_id: string, weight: number, goal_id = food.id): GoalLink => ({
    id: goal_id + target_id, goal_id, target_kind: 'habit_points', target_id, weight, position: 0, created_at: 1, deleted_at: null, _clock: {},
  })
  const ctx = {
    goals: [food, sleep], links: [rule('salad', 2.5), rule('alcohol', -3), rule('alcohol', -1, sleep.id)],
    tasks: [habit('salad'), habit('alcohol')], labels: [], projects: [], entries: [],
  }
  it('applies signed points once per day per goal, excluding empty days and undoing the last check-in', () => {
    const salad = done('salad', today)
    const alcohol = done('alcohol', today)
    const data = goalRatings({ ...ctx, tasks: [...ctx.tasks, salad, salad, alcohol] }, today)
    expect(data.ratings.get(food.id)?.map((d) => d.value)).toEqual([4.5])
    expect(data.ratings.get(sleep.id)?.map((d) => d.value)).toEqual([4])
    const ev = evaluateGoal(food, { ...ctx, entries: data.entries }, 'month', today)
    expect(ev.progress).toBeCloseTo(0.45)
    expect(ev.items).toHaveLength(1)
    expect(goalChart(food, data.entries, ev, today, 'month').mean).toBe(4.5)
    expect(goalRatings({ ...ctx, tasks: [...ctx.tasks, { ...salad, deleted_at: 1 }, { ...alcohol, completed_at: null }] }, today).entries).toEqual([])
  })
  it('keeps one rule across workspace changes and resumed pieces, including terminal completions', () => {
    const resumed = { ...habit('new'), split_from: { series: 'salad', date: today }, completed_at: 100 }
    const all = [...ctx.tasks, resumed]
    const links = [...ctx.links, rule('new', 2.5)]
    for (const tasks of [all, []]) {
      const data = goalRatings({ ...ctx, tasks, links }, today, all)
      expect(data.ratings.get(food.id)?.map((day) => day.value)).toEqual([7.5])
    }
    const tiny = { ...resumed, tiny: true }
    expect(goalRatings({ ...ctx, tasks: [...ctx.tasks, tiny] }, today).entries).toEqual([])
  })

  it('keeps ordinary links and subgoals out of the daily mean', () => {
    const child = mkGoal({ id: 'old', parent_id: food.id, counts_towards_parent: true, done_at: 1 })
    const links = [{ ...rule('salad', 1), target_kind: 'habit' }]
    const ev = evaluateGoal(food, { ...ctx, goals: [food, child], entries: [entry(today, 4)], links }, 'whole', today)
    expect(ev.progress).toBe(0.4)
    expect(ev.items).toHaveLength(1)
  })

  it('uses the resumed amount target and ignores a repaired completion past the split', () => {
    const tasks = [
      { ...habit('salad'), habit_amount: 3, completed_at: 1 },
      { ...habit('new'), habit_amount: 10, split_from: { series: 'salad', date: '2026-01-03' } },
    ]
    const tally = { id: 'a', series_id: 'new', date: today, device: 'd', count: 5, created_at: 1, deleted_at: null, _clock: {} }
    const data = goalRatings({ ...ctx, tasks, habitOpts: { tallies: [tally], weekStart: 1 } }, today)
    expect(data.entries).toEqual([])
  })

  it('counts genuine zero scores, uses manual means, clamps once and excludes skips, tiny and future dates', () => {
    const tasks = [...ctx.tasks, done('salad', today), done('alcohol', '2026-01-01'),
      { ...done('alcohol', '2026-01-02'), skipped: true }, { ...done('salad', '2026-01-03'), tiny: true }, done('salad', '2026-01-06')]
    const data = goalRatings({ ...ctx, tasks, entries: [entry('2026-01-01', 1), entry(today, 8), entry(today, 10)] }, today)
    expect(data.ratings.get(food.id)?.map((d) => [d.base, d.value])).toEqual([[9, 10], [1, 0]])
    expect(evaluateGoal(food, { ...ctx, entries: data.entries }, 'whole', today).progress).toBe(0.5)
  })
})
