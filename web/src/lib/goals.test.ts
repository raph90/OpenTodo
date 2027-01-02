import { goalEntries } from './measures'
import { averageOf, averageSettings, habitValues } from './goalAverage'
import { occurrenceId } from './ids'
import { goalDetail } from './goalHistory'
import { goalRelationships } from './goalRelationships'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { addDaysISO, setDateTime } from './dates'
import { goalChart, recordedAxis } from './goalChart'
import { evaluateGoal, periodWindow, scoreHabitForGoal, scoreMetricForGoal, scoreTasksForGoal } from './goals'
import { planSubGoalDateClamps } from './goalActions'
import { planResume } from './habitActions'
import { goalsEnabled } from './goalPrefs'
import type { Effect, Goal, GoalLink, GoalMetricEntry, HabitTally, Project, Task } from './types'

const mkGoal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g1', title: 'Half marathon', start_date: '2026-01-01', target_date: '2026-06-30',
  parent_id: null, counts_towards_parent: false, weight: 1, pinned_to_today: false,
  color: '', icon: null, metric_kind: '', metric_start: null, metric_target: null,
  metric_unit: '', metric_direction: '', metric_window_weeks: 0,
  done_at: 0, position: 0, created_at: 1, deleted_at: null, _clock: {}, ...over,
})

describe('shared goal contributions', () => {
  const link = (parent: string, child: string, weight = 1) => ({
    id: `${parent}:${child}`, goal_id: parent, target_id: child, target_kind: 'goal', weight,
    position: 0, created_at: 1, deleted_at: null, _clock: {},
  })
  const goals = ['health', 'fitness', 'race', 'run', 'rest'].map((id) => mkGoal({ id, done_at: id === 'run' ? 1 : 0 }))
  const [health, fitness, race] = goals
  it('resolves concurrent cycles and duplicate pairs identically in either replay order', () => {
    const links = [link('health', 'run'), link('run', 'rest'), link('rest', 'health'), link('health', 'run')]
    const a = goalRelationships(goals, links)
    const b = goalRelationships(goals, [...links].reverse())
    expect(a.edges).toEqual(b.edges)
    expect(a.blocked).toEqual(b.blocked)
    expect(a.edges).toHaveLength(2)
    expect(a.blocked).toHaveLength(1)
    expect(a.wouldCycle('health', 'health')).toBe(true)
    expect(a.wouldCycle(a.blocked[0].parentId, a.blocked[0].childId)).toBe(true)
  })
  const ctx = { goals, tasks: [], projects: [], labels: [], entries: [], links: [
    link('health', 'fitness'), link('health', 'race'), link('fitness', 'run', 3),
    link('race', 'run'), link('fitness', 'rest'), link('race', 'rest'),
  ] }
  it('weights one history independently in two branches without adding it again at the root', () => {
    expect(evaluateGoal(fitness, ctx).progress).toBe(0.75)
    expect(evaluateGoal(race, ctx).progress).toBe(0.5)
    expect(evaluateGoal(health, ctx).progress).toBe(0.625)
  })

  it('keeps legacy membership over duplicate links and ignores detached weights and disabled contributions', () => {
    const child = mkGoal({ id: 'run', parent_id: 'race', counts_towards_parent: true, done_at: 1 })
    const links = [{ ...link('fitness', 'run', 5), target_kind: 'subgoal' }, { ...link('fitness', 'rest'), contributes: false },
      link('race', 'run', 4), link('race', 'rest')]
    const context = { ...ctx, goals: goals.map((g) => g.id === child.id ? child : g), links }
    expect(evaluateGoal(fitness, context).items).toEqual([])
    expect(evaluateGoal(race, context).progress).toBe(0.5)
  })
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
      { id: 'e1', goal_id: 'g1', date: '2026-02-01', value: 400, note: '', measure_id: null, mode: '', position: 0, created_at: 1, deleted_at: null, _clock: {} },
      { id: 'e2', goal_id: 'g1', date: '2026-03-01', value: 350, note: '', measure_id: null, mode: '', position: 0, created_at: 2, deleted_at: null, _clock: {} },
    ]
    expect(scoreMetricForGoal(savings, entries, '2026-01-01', '2026-06-30').score).toBeCloseTo(0.75)

    const weight = mkGoal({ metric_kind: 'latest', metric_start: 90, metric_target: 80, metric_unit: 'kg' })
    const wEntries: GoalMetricEntry[] = [
      { id: 'w1', goal_id: 'g1', date: '2026-02-01', value: 85, note: '', measure_id: null, mode: '', position: 0, created_at: 1, deleted_at: null, _clock: {} },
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

  // goal-plan-linked-items: a linked project counts its sub-projects' tasks, at every depth.
  it('counts the tasks of a linked project\'s sub-projects', () => {
    const goal = mkGoal({ id: 'g', start_date: '2026-01-01', target_date: '2026-06-30' })
    const projects = [
      { id: 'w', name: 'Wedding', deleted_at: null },
      { id: 'v', name: 'Venue', parent_id: 'w', deleted_at: null },
      { id: 'f', name: 'Flowers', parent_id: 'v', deleted_at: null },
      { id: 'x', name: 'Old', parent_id: 'w', deleted_at: 5 },
      { id: 'o', name: 'Other', deleted_at: null },
    ] as Project[]
    const links: GoalLink[] = [{ id: 'l', goal_id: 'g', target_kind: 'project', target_id: 'w', weight: 1, position: 0, created_at: 1, deleted_at: null, _clock: {} }]
    const tasks = [
      mkTask({ id: 'a', project_id: 'w', completed_at: 100 }),
      mkTask({ id: 'b', project_id: 'v', completed_at: null }),
      mkTask({ id: 'c', project_id: 'f', completed_at: 100 }),
      mkTask({ id: 'd', project_id: 'x', completed_at: null }),
      mkTask({ id: 'e', project_id: 'o', completed_at: null }),
    ]
    const ev = evaluateGoal(goal, { goals: [goal], links, entries: [], tasks, projects, labels: [] }, 'whole', '2026-04-01')
    expect(ev.items[0].detail).toBe('2/3')
  })

  it('gives a reparented goal weight one without a link to the new parent', () => {
    const parent = mkGoal({ id: 'p' })
    const done = mkGoal({ id: 'a', parent_id: 'p', counts_towards_parent: true, done_at: 100, weight: 3 })
    const open = mkGoal({ id: 'b', parent_id: 'p', counts_towards_parent: true })
    const previous = mkGoal({ id: 'old' })
    const link = { id: 'w', goal_id: previous.id, target_kind: 'subgoal', target_id: done.id, weight: 5 } as GoalLink
    const ev = evaluateGoal(parent, { goals: [previous, parent, done, open], links: [link], entries: [], tasks: [], projects: [], labels: [] }, 'whole', '2026-04-01')
    expect(ev.items.find((i) => i.id === done.id)?.weight).toBe(1)
    expect(ev.progress).toBeCloseTo(1 / 2)
  })

  afterEach(() => { setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' }) })

  it('periodWindow starts the week on the week start setting', () => {
    const g = mkGoal({ start_date: '2026-01-01', target_date: '2026-12-31' })
    setDateTime({ date_format: 'system', time_format: 'system', week_start: 'sun' })
    expect(periodWindow(g, 'week', '2026-03-18')).toEqual({ start: '2026-03-15', end: '2026-03-21' })
    setDateTime({ date_format: 'system', time_format: 'system', week_start: 'mon' })
    expect(periodWindow(g, 'week', '2026-03-18')).toEqual({ start: '2026-03-16', end: '2026-03-22' })
  })

  it('periodWindow gives an ongoing goal the whole calendar period', () => {
    const g = mkGoal({ start_date: '2026-01-01', target_date: null })
    expect(periodWindow(g, 'month', '2026-03-15')).toEqual({ start: '2026-03-01', end: '2026-03-31' })
    expect(periodWindow(g, 'quarter', '2026-03-15')).toEqual({ start: '2026-01-01', end: '2026-03-31' })
  })

  it('periodWindow clamps month window inside goal dates', () => {
    const g = mkGoal({ start_date: '2026-03-10', target_date: '2026-03-20' })
    expect(periodWindow(g, 'month', '2026-03-15')).toEqual({ start: '2026-03-10', end: '2026-03-20' })
  })
})

const entry = (date: string, value: number, created_at = 1): GoalMetricEntry => ({
  id: `e-${date}-${created_at}`, goal_id: 'g1', date, value, note: '', measure_id: null, mode: '', position: 0, created_at, deleted_at: null, _clock: {},
})
const win = (g: Goal, today: string, progress = 0) => {
  const w = periodWindow(g, 'whole', today)
  return { progress, windowStart: w.start, windowEnd: w.end }
}

describe('goalChart: the progress chart against its target line', () => {
  beforeEach(() => { setDateTime({ date_format: 'system', time_format: 'system', week_start: 'mon' }) })
  afterEach(() => { setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' }) })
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

  it('uses the selected parent window for a shared average and its chart', () => {
    const short = mkGoal({ id: 'short', target_date: null, metric_window_weeks: 1 })
    const shared = { ...ctx, goals: [...ctx.goals, short], tasks: [], links: [
      { ...link, id: 'shared', goal_id: short.id, target_kind: 'goal', target_id: rating.id },
    ], entries: [...ctx.entries, entry('2026-01-10', 5)] }
    const week = goalDetail(short, shared, 'whole', '2026-01-11')
    expect(week.progress).toBeCloseTo(0.5)
    expect(goalChart(short, [], week, '2026-01-11').actual.at(-1)?.value).toBeCloseTo(50)
    expect(goalDetail(parent, shared, 'whole', '2026-01-11').progress).toBeCloseTo(0.7)
  })

  it('uses the same weights and closed habit days for the trend and calculation', () => {
    const ev = goalDetail(parent, ctx, 'whole', '2026-01-03')
    expect(ev.items[0].detail).toBe('1/2')
    expect(ev.items[1].average).toMatchObject({ count: 2, detail: '8 / 10' })
    expect(ev.history?.map((p) => p.date)).toEqual(['2026-01-02', '2026-01-03'])
    expect(ev.history?.[0].value).toBeCloseTo(90)
    expect(ev.progress).toBeCloseTo(0.6)
    expect(goalChart(parent, [], ev, '2026-01-03').actual.at(-1)?.value).toBeCloseTo(60)
  })

  it('keeps chart history when a child is only a navigation parent', () => {
    const nested = mkGoal({ id: 'nested' })
    const placement = { ...link, id: 'placement', goal_id: rating.id, target_kind: 'goal', target_id: nested.id, contributes: false }
    const ev = goalDetail(parent, { ...ctx, goals: [...ctx.goals, nested], links: [link, placement] }, 'whole', '2026-01-03')
    expect(ev.history?.[0].value).toBeCloseTo(90)
  })

  it('averages only live readings in the selected period, including multiple logs on one day', () => {
    const entries = [...ctx.entries, entry('2026-02-01', 10), entry('2026-02-01', 8, 2), { ...entry('2026-02-02', 0), deleted_at: 1 }]
    const ev = goalDetail(rating, { ...ctx, entries }, 'month', '2026-02-04')
    expect(ev.progress).toBeCloseTo(0.9)
    expect(goalChart(rating, entries, ev, '2026-02-04', 'month').mean).toBe(9)
    expect(goalDetail(rating, ctx, 'month', '2026-02-04').progress).toBe(0)
  })
})


// goal-average-metric 2.1-2.4: the Average metric and windows (spec scenarios).
describe('average goals', () => {
  const avg = (over: Partial<Goal>) => mkGoal({ id: 'avg', metric_kind: 'average', metric_group: 'day', metric_combine: 'mean', metric_fill: null, start_date: null, target_date: null, ...over } as Partial<Goal>)
  const ctx = (goal: Goal, over: Record<string, unknown> = {}) => ({ goals: [goal], links: [], tasks: [] as Task[], labels: [], projects: [], entries: [] as GoalMetricEntry[], ...over })
  const avgEntry = (date: string, value: number): GoalMetricEntry => ({ ...entry(date, value), goal_id: 'avg', id: `${date}:${value}` })

  it('reads each older kind through the conversion table', () => {
    expect(averageSettings(mkGoal({ metric_kind: 'average', metric_target: 10, metric_start: 2 }))).toMatchObject({ group: 'day', combine: 'mean', fill: null, windowWeeks: 0, target: 10, start: 2, direction: 'above' })
    expect(averageSettings(mkGoal({ metric_kind: 'running_average', metric_target: 7, metric_window_weeks: 4, metric_direction: 'below' }))).toMatchObject({ group: 'week', combine: 'mean', fill: null, windowWeeks: 4, target: 7, direction: 'below' })
    expect(averageSettings(mkGoal({ metric_kind: 'daily_rating', metric_start: 5 }))).toMatchObject({ group: 'day', combine: 'mean', fill: null, target: 10, start: 0 })
    expect(averageSettings(mkGoal({ metric_kind: 'total' }))).toBeNull()
  })

  it('Daily ratings: 7 then 9 on separate days scores 70% then 80%, a daily rating keeps that score', () => {
    const g = avg({ metric_target: 10 })
    expect(evaluateGoal(g, ctx(g, { entries: [avgEntry('2026-01-01', 7)] }), 'whole', '2026-01-03').progress).toBeCloseTo(0.7)
    expect(evaluateGoal(g, ctx(g, { entries: [avgEntry('2026-01-01', 7), avgEntry('2026-01-02', 9)] }), 'whole', '2026-01-03').progress).toBeCloseTo(0.8)
    const old = mkGoal({ id: 'avg', metric_kind: 'daily_rating', metric_start: 5, target_date: null })
    const ev = evaluateGoal(old, ctx(old, { entries: [avgEntry('2026-01-01', 7), avgEntry('2026-01-02', 9)] }), 'whole', '2026-01-03')
    expect(ev.progress).toBeCloseTo(0.8)
    expect(ev.items[0].detail).toBe('8 / 10')
  })

  it('Habit points no longer count', () => {
    const old = mkGoal({ id: 'avg', metric_kind: 'daily_rating', target_date: null })
    const habit = mkTask({ id: 'salad', habit: true, recurrence: 'every day', due: { date: '2026-01-03' } })
    const done = mkTask({ id: occurrenceId('salad', '2026-01-02'), series_id: 'salad', due: { date: '2026-01-02' }, completed_at: 100 })
    const points: GoalLink = { id: 'p', goal_id: 'avg', target_kind: 'habit_points', target_id: 'salad', weight: 2, position: 0, created_at: 1, deleted_at: null, _clock: {} }
    const ev = evaluateGoal(old, ctx(old, { entries: [avgEntry('2026-01-02', 6)], tasks: [habit, done], links: [points] }), 'whole', '2026-01-03')
    expect(ev.progress).toBeCloseTo(0.6)
    expect(ev.items).toHaveLength(1)
  })

  it('Pages a week over eight weeks: 87.5, not achieving, 87.5%', () => {
    // Monday 2 March 2026; the eight finished weeks start 5 January.
    const weeks = [120, 90, 0, 110, 100, 80, 130, 70]
    const values = new Map<string, number[]>()
    weeks.forEach((n, i) => { if (n) values.set(addDaysISO('2026-01-05', 7 * i), [n]) })
    const s = averageSettings(avg({ metric_group: 'week', metric_combine: 'sum', metric_fill: 0, metric_window_weeks: 8, metric_target: 100 }))!
    const r = averageOf(s, values, { today: '2026-03-02', goalStart: '2025-11-01', goalEnd: null, weekStart: 1 })
    expect(r.buckets.map((b) => b.value)).toEqual(weeks)
    expect(r.value).toBe(87.5)
    expect(r.achieving).toBe(false)
    expect(r.score).toBeCloseTo(0.875)
    // On Sunday the week of 70 already counts: it lifts the average as the empty week of 29 December leaves the window.
    expect(averageOf(s, values, { today: '2026-03-01', goalStart: '2025-11-01', goalEnd: null, weekStart: 1 }).value).toBe(87.5)
    // Without it the value would be the eight finished weeks before: 78.75.
    expect(averageOf(s, new Map([...values].filter(([d]) => d !== '2026-02-23')), { today: '2026-03-01', goalStart: '2025-11-01', goalEnd: null, weekStart: 1 }).value).toBe(630 / 8)
    // A week in progress below the average waits; one above it joins at once and the oldest week leaves (goal-live-progress D4).
    expect(averageOf(s, new Map([...values, ['2026-03-02', [30]]]), { today: '2026-03-04', goalStart: '2025-11-01', goalEnd: null, weekStart: 1 }).value).toBe(87.5)
    const good = averageOf(s, new Map([...values, ['2026-03-02', [500]]]), { today: '2026-03-03', goalStart: '2025-11-01', goalEnd: null, weekStart: 1 })
    expect(good.value).toBe(135)
    expect(good.buckets).toHaveLength(8)
    expect(good.buckets.at(-1)).toMatchObject({ start: '2026-03-02', end: '2026-03-02', value: 500 })
    // Reopened on Thursday with nothing new, the week keeps Monday's date (review).
    const later = averageOf(s, new Map([...values, ['2026-03-02', [500]]]), { today: '2026-03-05', goalStart: '2025-11-01', goalEnd: null, weekStart: 1 })
    expect(later.buckets.at(-1)?.end).toBe('2026-03-02')
  })

  it('a weekly total that must stay Below waits for the week to end (goal-live-progress D4)', () => {
    const s = averageSettings(avg({ metric_group: 'week', metric_combine: 'sum', metric_fill: null, metric_direction: 'below', metric_target: 5, metric_start: 20 }))!
    const values = new Map([['2026-02-23', [8]], ['2026-03-02', [1]]])
    expect(averageOf(s, values, { today: '2026-03-03', goalStart: '2026-02-23', goalEnd: null, weekStart: 1 }).value).toBe(8)
  })

  it('a first week in progress counts once it meets the target (goal-live-progress D4)', () => {
    const s = averageSettings(avg({ metric_group: 'week', metric_combine: 'sum', metric_fill: 0, metric_target: 100 }))!
    const at = (n: number) => averageOf(s, new Map([['2026-03-02', [n]]]), { today: '2026-03-04', goalStart: '2026-03-02', goalEnd: null, weekStart: 1 }).value
    expect(at(30)).toBe(null)
    expect(at(120)).toBe(120)
  })

  it('Sleep with a default night: 20 entries averaging 7.6 over 28 nights is 7.29 hours, behind, 79%', () => {
    const values = new Map<string, number[]>()
    for (let i = 0; i < 20; i++) values.set(`2026-02-${String(i + 1).padStart(2, '0')}`, [7.6])
    const s = averageSettings(avg({ metric_fill: 6.5, metric_window_weeks: 4, metric_target: 7.5, metric_start: 6.5 }))!
    const r = averageOf(s, values, { today: '2026-03-01', goalStart: '2026-01-01', goalEnd: null })
    expect(r.count).toBe(28)
    expect(r.value).toBeCloseTo(7.286, 2)
    expect(r.achieving).toBe(false)
    expect(r.score).toBeCloseTo(0.786, 2)
  })

  it('A young goal averages only the weeks since it started', () => {
    const s = averageSettings(avg({ metric_group: 'week', metric_combine: 'sum', metric_fill: 0, metric_window_weeks: 8, metric_target: 100 }))!
    const values = new Map([['2026-02-10', [60]], ['2026-02-17', [90]], ['2026-02-24', [120]]])
    const r = averageOf(s, values, { today: '2026-03-02', goalStart: '2026-02-09', goalEnd: null, weekStart: 1 })
    expect(r.count).toBe(3)
    expect(r.value).toBe(90)
  })

  it('Weekdays-only habit: weekends are not counted as zero; a measured habit reads its day values', () => {
    const series = mkTask({ id: 'h', habit: true, habit_measure: true, habit_unit: 'pages', recurrence: 'every weekday', due: { date: '2026-03-02' } } as Partial<Task>)
    const rec = (date: string, v: number) => mkTask({ id: occurrenceId('h', date), series_id: 'h', due: { date }, completed_at: 100, habit_value: v } as Partial<Task>)
    const tasks = [series, rec('2026-02-23', 10), rec('2026-02-24', 20)]
    const src = habitValues(series, tasks, '2026-02-23', '2026-03-01', '2026-03-02')
    const s = averageSettings(avg({ metric_source: 'habit', metric_habit_id: 'h', metric_fill: 0, metric_target: 10 }))!
    const r = averageOf(s, src.values, { today: '2026-03-02', goalStart: '2026-02-23', goalEnd: null }, src.repeats)
    expect(r.buckets.map((b) => b.start)).toEqual(['2026-02-23', '2026-02-24', '2026-02-25', '2026-02-26', '2026-02-27'])
    expect(r.value).toBe(6)
  })

  it('a week counts only days inside the goal: March 4 to 6 reads 10, not 1,110 (review)', () => {
    const s = averageSettings(avg({ metric_group: 'week', metric_combine: 'sum', metric_target: 100 }))!
    const values = new Map([['2026-03-02', [100]], ['2026-03-05', [10]], ['2026-03-08', [1000]]])
    expect(averageOf(s, values, { today: '2026-03-16', goalStart: '2026-03-04', goalEnd: '2026-03-06', weekStart: 1 }).value).toBe(10)
  })

  it('reads the newest days of a long goal, and 99.95 of 100 is behind (review)', () => {
    const s = averageSettings(avg({ metric_target: 100 }))!
    const values = new Map([['2026-03-01', [99.95]]])
    const r = averageOf(s, values, { today: '2026-03-02', goalStart: '2020-01-01', goalEnd: null })
    expect(r.buckets.at(-1)?.start).toBe('2026-03-01')
    const g = avg({ metric_target: 100, start_date: '2026-03-01' })
    const ev = evaluateGoal(g, ctx(g, { entries: [avgEntry('2026-03-01', 99.95)] }), 'whole', '2026-03-02')
    expect(ev.onPace).toBe(false)
  })

  it('resuming a measured habit keeps its measure and unit (review)', () => {
    const series = mkTask({ id: 'h', habit: true, habit_measure: true, habit_unit: 'pages', recurrence: 'every day', due: { date: '2026-03-01' }, habit_graduated_at: 1, completed_at: 1 } as Partial<Task>)
    const plan = planResume(series, [series], 2, '2026-03-04')!
    expect(plan.changes[0].patch).toMatchObject({ habit_measure: true, habit_unit: 'pages' })
  })

  it('resuming a habit keeps its colour and icon (fork: habits-cards)', () => {
    const series = mkTask({ id: 'h', habit: true, habit_color: '#22c55e', habit_icon: 'book-open', recurrence: 'every day', due: { date: '2026-03-01' }, habit_graduated_at: 1, completed_at: 1 } as Partial<Task>)
    const plan = planResume(series, [series], 2, '2026-03-04')!
    expect(plan.changes[0].patch).toMatchObject({ habit_color: '#22c55e', habit_icon: 'book-open' })
  })

  it('a calendar period draws its rolling line over the whole period, not the stored window (review)', () => {
    const s = averageSettings(avg({ metric_window_weeks: 1, metric_target: 10 }))!
    const values = new Map<string, number[]>()
    for (let i = 0; i < 20; i++) values.set(addDaysISO('2026-03-01', i), [i < 10 ? 0 : 10])
    const r = averageOf(s, values, { today: '2026-03-25', goalStart: '2026-03-01', goalEnd: null, period: { start: '2026-03-01', end: '2026-03-31' } })
    expect(r.buckets.filter((b) => b.rolling !== null).at(-1)?.rolling).toBe(r.value)
  })

  it("a parent's window bounds a sub-goal's carried reading (review)", () => {
    const parent = mkGoal({ id: 'p', start_date: '2026-01-01', target_date: null, metric_window_weeks: 1 } as Partial<Goal>)
    const child = mkGoal({ id: 'c', parent_id: 'p', counts_towards_parent: true, metric_kind: 'milestone', metric_start: 0, metric_target: 10, start_date: '2026-01-01', target_date: null })
    const old = { ...entry('2026-01-05', 10), goal_id: 'c' }
    const ev = evaluateGoal(parent, ctx(parent, { goals: [parent, child], entries: [old] }), 'whole', '2026-03-04')
    expect(ev.progress).toBe(0)
  })

  it('without a start date or a value there is nothing to count, whatever the fill (review)', () => {
    const s = averageSettings(avg({ metric_fill: 100, metric_target: 100 }))!
    expect(averageOf(s, new Map(), { today: '2026-03-02', goalStart: null, goalEnd: null })).toMatchObject({ value: null, achieving: false, score: 0, count: 0 })
  })

  it('Below: at or under the target is achieving', () => {
    const s = averageSettings(avg({ metric_direction: 'below', metric_target: 5, metric_start: 10 }))!
    expect(averageOf(s, new Map([['2026-03-01', [4]]]), { today: '2026-03-02', goalStart: null, goalEnd: null })).toMatchObject({ value: 4, achieving: true, score: 1 })
    expect(averageOf(s, new Map([['2026-03-01', [7.5]]]), { today: '2026-03-02', goalStart: null, goalEnd: null })).toMatchObject({ achieving: false, score: 0.5 })
  })

  it('skipped days are excused and failed days count as missed (habit-failed D3)', () => {
    const g = mkGoal({ id: 'eat', start_date: '2026-12-08', target_date: null } as Partial<Goal>)
    const series = mkTask({ id: 'din', habit: true, recurrence: 'every day', due: { date: '2026-12-14' } })
    const rec = (date: string, extra: Partial<Task>) => mkTask({ id: occurrenceId('din', date), series_id: 'din', due: { date }, completed_at: 100, ...extra })
    const days = [rec('2026-12-08', { tiny: true }), rec('2026-12-09', { skipped: true }), rec('2026-12-10', { tiny: true }),
      rec('2026-12-11', { skipped: true }), rec('2026-12-12', { skipped: true, failed: true }), rec('2026-12-13', {})]
    const link: GoalLink = { id: 'l', goal_id: 'eat', target_kind: 'habit', target_id: 'din', weight: 1, position: 0, created_at: 1, deleted_at: null, _clock: {} }
    const base = ctx(g, { tasks: [series, ...days], links: [link] })
    // Kept 8th, 10th and 13th; failed 12th; skipped 9th and 11th left out.
    expect(evaluateGoal(g, base, 'whole', '2026-12-13').items[0].detail).toBe('3/4')
  })

  it("an ended goal's window closes at its deadline (review)", () => {
    const g = mkGoal({ id: 'w', start_date: '2026-11-01', target_date: '2026-12-06', metric_window_weeks: 1 } as Partial<Goal>)
    const series = mkTask({ id: 'h', habit: true, recurrence: 'every day', due: { date: '2026-12-14' } })
    const late = mkTask({ id: occurrenceId('h', '2026-12-10'), series_id: 'h', due: { date: '2026-12-10' }, completed_at: 1 })
    const link: GoalLink = { id: 'l', goal_id: 'w', target_kind: 'habit', target_id: 'h', weight: 1, position: 0, created_at: 1, deleted_at: null, _clock: {} }
    const early = mkTask({ id: occurrenceId('h', '2026-12-05'), series_id: 'h', due: { date: '2026-12-05' }, completed_at: 1 })
    const ev = evaluateGoal(g, ctx(g, { tasks: [series, early, late], links: [link] }), 'whole', '2026-12-13')
    expect(ev.windowEnd).toBe('2026-12-06')
    // 5 Dec kept, 6 Dec missed; the 10 Dec check-in falls after the deadline.
    expect(ev.items[0].detail).toBe('1/2')
  })

  it("a weekly target follows the person's week start (review)", () => {
    const series = mkTask({ id: 'lift', habit: true, recurrence: 'every day', habit_target: 2, habit_period: 'week', due: { date: '2026-03-03' } } as Partial<Task>)
    const rec = (date: string) => mkTask({ id: occurrenceId('lift', date), series_id: 'lift', due: { date }, completed_at: 100 })
    const rows = [rec('2026-03-01'), rec('2026-03-02')]
    expect(scoreHabitForGoal(series, rows, '2026-03-01', '2026-03-31', '2026-03-02', { weekStart: 0 })).toMatchObject({ kept: 1, total: 1 })
    expect(scoreHabitForGoal(series, rows, '2026-03-01', '2026-03-31', '2026-03-02', { weekStart: 1 })).toMatchObject({ kept: 0, total: 1 })
  })

  it('nested rolling windows never reach past a deadline, either way round (review)', () => {
    const series = mkTask({ id: 'h', habit: true, recurrence: 'every day', due: { date: '2026-12-14' } })
    const rec = (date: string) => mkTask({ id: occurrenceId('h', date), series_id: 'h', due: { date }, completed_at: 1 })
    const tasks = [series, rec('2026-12-05'), rec('2026-12-07'), rec('2026-12-10')]
    // An ongoing parent (last week: 7 to 13 December) over a child that ended on 6 December: nothing in common.
    const child = mkGoal({ id: 'c', parent_id: 'p', counts_towards_parent: true, start_date: '2026-11-01', target_date: '2026-12-06', metric_window_weeks: 1 } as Partial<Goal>)
    const link: GoalLink = { id: 'l', goal_id: 'c', target_kind: 'habit', target_id: 'h', weight: 1, position: 0, created_at: 1, deleted_at: null, _clock: {} }
    const inner = evaluateGoal(child, ctx(child, { tasks, links: [link] }), 'whole', '2026-12-13', new Set(), { start: '2026-12-07', end: '2026-12-13' })
    expect(inner.items[0].detail).toBe('0/0')
    // An ended parent (to 6 December) over an ongoing windowed child: the child's window closes on 6 December.
    const open = mkGoal({ id: 'o', parent_id: 'p', counts_towards_parent: true, start_date: '2026-11-01', target_date: null, metric_window_weeks: 1 } as Partial<Goal>)
    const link2 = { ...link, id: 'l2', goal_id: 'o' }
    const ended = evaluateGoal(open, ctx(open, { tasks, links: [link2] }), 'whole', '2026-12-13', new Set(), { start: '2026-11-01', end: '2026-12-06' })
    expect(ended.windowEnd).toBe('2026-12-06')
    expect(ended.items[0].detail).toBe('1/2')
  })

  it('a target reached on Wednesday is recorded from Thursday (review)', () => {
    const series = mkTask({ id: 'lift', habit: true, recurrence: 'every day', habit_target: 2, habit_period: 'week', due: { date: '2026-03-05' } } as Partial<Task>)
    const rec = (date: string) => mkTask({ id: occurrenceId('lift', date), series_id: 'lift', due: { date }, completed_at: 100 })
    const seen: string[] = []
    scoreHabitForGoal(series, [rec('2026-03-02'), rec('2026-03-04')], '2026-03-02', '2026-03-31', '2026-03-06', undefined, (d) => seen.push(d))
    expect(seen).toEqual(['2026-03-05'])
  })

  it('a weekly target counts this week once it is met, not before (goal-live-progress D1)', () => {
    const series = mkTask({ id: 'lift', habit: true, recurrence: 'every day', habit_target: 2, habit_period: 'week', due: { date: '2026-03-05' } } as Partial<Task>)
    const rec = (date: string) => mkTask({ id: occurrenceId('lift', date), series_id: 'lift', due: { date }, completed_at: 100 })
    const one = scoreHabitForGoal(series, [rec('2026-03-02')], '2026-03-02', '2026-03-31', '2026-03-04')
    expect(one).toMatchObject({ kept: 0, total: 0 })
    const two = scoreHabitForGoal(series, [rec('2026-03-02'), rec('2026-03-04')], '2026-03-02', '2026-03-31', '2026-03-04')
    expect(two).toMatchObject({ kept: 1, total: 1, score: 1 })
  })

  it('Healthy eating over four weeks: habits scored over the window only, achieving above 80%', () => {
    const g = mkGoal({ id: 'eat', start_date: '2026-01-01', target_date: null, success_percent: 80, metric_window_weeks: 4 } as Partial<Goal>)
    const series = mkTask({ id: 'veg', habit: true, recurrence: 'every day', due: { date: '2026-03-02' } })
    // Nothing kept in January; in the four finished weeks (2 Feb to 1 Mar), 24 of 28 days kept (86%).
    const kept: Task[] = []
    for (let i = 0; i < 28; i++) {
      if (i % 7 === 6) continue
      const date = addDaysISO('2026-02-02', i)
      kept.push(mkTask({ id: occurrenceId('veg', date), series_id: 'veg', due: { date }, completed_at: 100 }))
    }
    const link: GoalLink = { id: 'l', goal_id: 'eat', target_kind: 'habit', target_id: 'veg', weight: 1, position: 0, created_at: 1, deleted_at: null, _clock: {} }
    const proj: GoalLink = { ...link, id: 'p', target_kind: 'project', target_id: 'p1' }
    const tasks = [series, ...kept, mkTask({ id: 'a', completed_at: 1 }), mkTask({ id: 'b' })]
    const ev = evaluateGoal(g, ctx(g, { tasks, links: [link] }), 'whole', '2026-03-02')
    // The window is the last 28 days up to today; today, not yet checked in, waits (goal-live-progress D1, D3).
    expect(ev.items[0].detail).toBe('23/27')
    expect(ev.progress).toBeCloseTo(23 / 27)
    expect(ev.onPace).toBe(true)
    const tonight = mkTask({ id: occurrenceId('veg', '2026-03-02'), series_id: 'veg', due: { date: '2026-03-02' }, completed_at: 200 })
    expect(evaluateGoal(g, ctx(g, { tasks: [...tasks, tonight], links: [link] }), 'whole', '2026-03-02').items[0].detail).toBe('24/28')
    const withProject = evaluateGoal(g, ctx(g, { tasks, links: [proj], projects: [{ id: 'p1', name: 'Kitchen', deleted_at: null } as Project] }), 'whole', '2026-03-02')
    expect(withProject.items[0].detail).toBe('1/2')
  })
})

// fork: goal-average-bounds: an Average goal's axis hugs what was recorded, not zero.
describe('an Average goal\'s axis', () => {
  it('runs from the lowest recorded value less 20% to the highest plus 20%', () => {
    const a = recordedAxis([6, 7, 8], 7.5)
    expect(a.yMin).toBeCloseTo(4.8)
    expect(a.yMax).toBeCloseTo(9.6)
    expect(a.ticks.every((v) => v >= a.yMin && v <= a.yMax)).toBe(true)
    expect(a.ticks.length).toBeGreaterThan(1)
  })
  it('widens only to keep the target in view, and starts at zero with nothing recorded', () => {
    expect(recordedAxis([6, 7], 10).yMax).toBe(10)
    expect(recordedAxis([6, 7], 3).yMin).toBe(3)
    expect(recordedAxis([], 7.5)).toMatchObject({ yMin: 0, yMax: 7.5 })
    expect(recordedAxis([], 0)).toMatchObject({ yMin: -1, yMax: 1 })
  })
})

describe('Average goals from activities (activities 4.3)', () => {
  const avg = (over: Partial<Goal>) => mkGoal({ id: 'g', metric_kind: 'average', metric_source: 'activities', metric_group: 'day', metric_combine: 'sum', metric_fill: null, metric_direction: 'below', start_date: null, target_date: null, ...over } as Partial<Goal>)
  const act = (id: string, title: string) => mkTask({ id, title, habit: true, habit_activity: true } as Partial<Task>)
  const effect = (source: string, amount: number) => ({ id: `e-${source}`, source_kind: 'activity', source_id: source, target_kind: 'goal', target_id: 'g', amount, position: 0, created_at: 0, deleted_at: null, _clock: {} }) as Effect
  const tally = (series: string, date: string, count: number) => ({ id: `${series}-${date}`, series_id: series, date, device: 'phone', count, created_at: 0, deleted_at: null, _clock: {} }) as HabitTally

  it('≤ 600 treat kcal a day: 45 g of Chocolate today reads 238.5 and is on target', () => {
    const g = avg({ metric_target: 600, metric_unit: 'kcal', start_date: '2026-12-15' })
    const ev = evaluateGoal(g, { goals: [g], links: [], entries: [], tasks: [act('choc', 'Chocolate'), act('take', 'Takeaway')], projects: [], labels: [],
      effects: [effect('choc', 5.3), effect('take', 1200)], habitOpts: { tallies: [tally('choc', '2026-12-15', 45)] } }, 'whole', '2026-12-15')
    expect(ev.items[0].average?.result?.value).toBeCloseTo(238.5)
    expect(ev.items[0].average?.result?.achieving).toBe(true)
  })

  it('≤ £40 takeaways a week: four at £14 make £56, over target; an empty day counts as 0', () => {
    const g = avg({ metric_target: 40, metric_unit: '£', metric_group: 'week', start_date: '2026-11-30' })
    const tallies = ['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-12'].map((d) => tally('take', d, 1))
    const ctx = { goals: [g], links: [], entries: [], tasks: [act('take', 'Takeaway')], projects: [], labels: [], effects: [effect('take', 14)], habitOpts: { tallies, weekStart: 1 } }
    const r = evaluateGoal(g, ctx, 'whole', '2026-12-15').items[0].average!.result!
    expect(r.buckets.map((b) => b.value)).toEqual([0, 56])
    expect(r.achieving).toBe(true)
    const last = evaluateGoal(avg({ ...g, start_date: '2026-12-07' }), { ...ctx, goals: [avg({ ...g, start_date: '2026-12-07' })] }, 'whole', '2026-12-15').items[0].average!.result!
    expect(last.value).toBe(56)
    expect(last.achieving).toBe(false)
  })
  it('a weekly sum is not padded by the fill: one £14 log with a fill of 10 reads £14 (PR #80 review)', () => {
    const g = avg({ metric_target: 40, metric_unit: '£', metric_group: 'week', metric_combine: 'sum', metric_direction: 'below', metric_fill: 10, start_date: '2026-12-07' })
    const ctx = { goals: [g], links: [], entries: [], tasks: [act('take', 'Takeaway')], projects: [], labels: [], effects: [effect('take', 14)], habitOpts: { tallies: [tally('take', '2026-12-07', 1)], weekStart: 1 } }
    const r = evaluateGoal(g, ctx, 'whole', '2026-12-22').items[0].average!.result!
    expect(r.buckets.map((b) => b.value)).toEqual([14, 10])
  })
  it('a weekly mean is per day: 700 kcal on Monday alone reads 100 a day (PR #78 review)', () => {
    const g = avg({ metric_target: 300, metric_unit: 'kcal', metric_group: 'week', metric_combine: 'mean', start_date: '2026-12-07' })
    const ctx = { goals: [g], links: [], entries: [], tasks: [act('take', 'Takeaway')], projects: [], labels: [], effects: [effect('take', 700)], habitOpts: { tallies: [tally('take', '2026-12-07', 1)], weekStart: 1 } }
    const r = evaluateGoal(g, ctx, 'whole', '2026-12-15').items[0].average!.result!
    expect(r.buckets[0].value).toBe(100)
    // The week in progress: Monday's 700 and a finished Tuesday with nothing read 350 a day.
    const up = avg({ ...g, metric_direction: 'above' })
    const now = evaluateGoal(up, { ...ctx, goals: [up], habitOpts: { ...ctx.habitOpts, tallies: [tally('take', '2026-12-14', 1)] } }, 'whole', '2026-12-16').items[0].average!.result!
    // Dated at the last day it includes (Tuesday), not at Monday's log (PR #80 review).
    expect(now.buckets.at(-1)).toMatchObject({ start: '2026-12-14', end: '2026-12-15', value: 350 })
  })
})

it('uses only available stat levels within the goal dates for reach, latest and average', () => {
  const levels = [99, 80, 60, 100].map((level,i) => ({ date: ['2026-05-31','2026-06-02','2026-06-03','2026-07-01'][i], level }))
  for (const [metric_kind, expected] of [['milestone',80],['latest',60],['average',70]] as const) {
    const goal = mkGoal({ metric_kind, metric_measure_id: 'stat:s', start_date: '2026-06-01', metric_target: 100 })
    const today = '2026-07-02'
    const entries = goalEntries([goal], [], [], { tasks: [], today, statLevels: new Map([['s',levels]]) })
    const ev = evaluateGoal(goal, { entries, tasks: [], links: [], goals: [goal], projects: [], labels: [] }, 'whole', today)
    expect(ev.progress).toBeCloseTo(expected/100)
    expect(goalChart(goal, entries, ev, today, 'whole').actual.at(-1)?.value).toBe(expected)
  }
})

it('weights a specific task independently of project completion, including reopening and deletion', () => {
  const goal = mkGoal()
  const links = ['task','project'].map((target_kind,i) => ({ id: target_kind, goal_id: goal.id, target_kind, target_id: i ? 'p1' : 'direct', weight: i ? 1 : 2 } as GoalLink))
  const score = (task: Task) => evaluateGoal(goal, {
    goals: [goal], links, projects: [{ id: 'p1', name: 'Release' } as Project], labels: [], entries: [],
    allTasks: [task, mkTask({ id: 'walk', habit: true }), mkTask({ id: 'bill' })], tasks: [mkTask(), mkTask({ id:'t2', completed_at: 10 })],
  }, 'whole', '2026-05-01').progress
  const task = mkTask({ id: 'direct', project_id: null, completed_at: 10 })
  expect(score(task)).toBeCloseTo(5/6)
  expect(score({ ...task, series_id: 'bill' })).toBeCloseTo(5/6)
  expect(score({ ...task, series_id: 'missing' })).toBeCloseTo(0.5)
  expect(score({ ...task, series_id: 'walk' })).toBeCloseTo(0.5)
  expect(score({ ...task, series_id: 'bill', skipped: true })).toBeCloseTo(0.5)
  expect(score({ ...task, completed_at: null })).toBeCloseTo(1/6)
  expect(score({ ...task, deleted_at: 20 })).toBeCloseTo(0.5)
})
