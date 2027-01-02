import { describe, expect, it } from 'vitest'
import { addDaysISO } from './dates'
import { goalPlan, planMonths, planPeriod, type PlanContext } from './goalPlan'
import { goalFamily, linkedPlan, pieceOn, planWindow, type LinkInput } from './goalPlanLinks'
import { occurrenceId } from './ids'
import type { GoalLink, Project, Task } from './types'

// 2027-01-04 is a Monday; weeks start on Monday.
const today = '2027-01-06'
const noon = (d: string) => Date.parse(`${d}T12:00:00Z`)
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const monday = (iso: string) => addDaysISO(iso, -((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7))
const ctx: PlanContext = { today, dayOf, habits: new Set(['swim', 'gym']) }
const window = { from: '2027-01-04', to: '2027-01-31' }

const task = (id: string, over: Partial<Task> = {}): Task =>
  ({ id, title: id, due: null, completed_at: null, labels: [], created_at: noon('2026-12-01'), ...over }) as unknown as Task
const link = (kind: GoalLink['target_kind'], target: string, goal = 'g'): GoalLink =>
  ({ id: `${goal}-${kind}-${target}`, goal_id: goal, target_kind: kind, target_id: target, weight: 1, position: 0, created_at: 1, deleted_at: null, _clock: {} }) as GoalLink
const project = (id: string, parent?: string): Project => ({ id, name: id, parent_id: parent ?? null, deleted_at: null, archived: false }) as unknown as Project
const record = (series: string, date: string, over: Partial<Task> = {}) =>
  task(occurrenceId(series, date), { series_id: series, occurrence_date: date, due: { date }, ...over })

const input = (over: Partial<LinkInput>): LinkInput => ({ goalId: 'g', window, links: [], tasks: [], projects: [], weekStart: 1, ...over })

describe('linkedPlan (goal-plan-linked-items)', () => {
  it('brings in a sub-project task on its due date and a start row on its start date', () => {
    const band = task('band', { project_id: 'venue', due: { date: '2027-01-08' }, start: '2027-01-04' })
    const old = task('old', { project_id: 'wedding', due: { date: '2026-12-20' } })
    const other = task('other', { project_id: 'elsewhere', due: { date: '2027-01-08' } })
    const view = linkedPlan(input({ links: [link('project', 'wedding')], projects: [project('wedding'), project('venue', 'wedding')], tasks: [band, old, other] }), ctx)
    expect(view.items.map((i) => [i.task.id, i.day, !!i.start])).toEqual([['band', '2027-01-08', false], ['band', '2027-01-04', true]])
  })

  it('shows a linked label task once, and a planned one as the planned item', () => {
    const speech = task('speech', { labels: ['l1'], due: { date: '2027-01-07' } })
    const linked = linkedPlan(input({ links: [link('label', 'l1')], tasks: [speech] }), ctx)
    const planned = { ...speech, plan_goal_id: 'g' }
    const plan = goalPlan('2027-01-31', [planned], ctx, monday, linked)
    const thursday = plan.weeks[0].days.find((d) => d.date === '2027-01-07')!
    expect(thursday.items).toHaveLength(1)
    expect(thursday.items[0].linked).toBeUndefined()
  })

  it('puts sector tasks under their week, month or the first month of a quarter in the window', () => {
    const tasks = [
      task('w', { labels: ['l'], sector: '2027-W02' }),
      task('m', { labels: ['l'], sector: '2027-01' }),
      task('q', { labels: ['l'], sector: '2027-Q1' }),
      task('dated', { labels: ['l'], sector: '2027-W02', due: { date: '2027-01-12' } }),
      task('outside', { labels: ['l'], sector: '2027-W20' }),
    ]
    const view = linkedPlan(input({ links: [link('label', 'l')], tasks, window: { from: '2027-02-10', to: '2027-03-31' } }), ctx)
    expect(view.sector.map((s) => [s.task.id, s.key, s.quarter])).toEqual([['q', '2027-02', 1]])
    const jan = linkedPlan(input({ links: [link('label', 'l')], tasks }), ctx)
    expect(jan.sector.map((s) => [s.task.id, s.key, s.quarter])).toEqual([['w', '2027-01-11', null], ['m', '2027-01', null], ['q', '2027-01', 1]])
  })

  it('counts a sector task as missed once its period ends open', () => {
    const past = task('p', { labels: ['l'], sector: '2027-W01' })
    const done = task('d', { labels: ['l'], sector: '2027-W01', completed_at: noon('2027-01-05') })
    const view = linkedPlan(input({ links: [link('label', 'l')], tasks: [past, done], window: { from: '2027-01-04', to: '2027-01-31' } }), { ...ctx, today: '2027-01-12' })
    expect(view.sector.map((s) => s.status)).toEqual(['missed', 'kept'])
  })

  it('lists a fixed-day habit on its days, a record where it has one', () => {
    const gym = task('gym', { habit: true, recurrence: 'every monday', due: { date: '2027-01-04' } } as Partial<Task>)
    const done = record('gym', '2027-01-04', { completed_at: noon('2027-01-04') })
    const view = linkedPlan(input({ links: [link('habit', 'gym')], tasks: [gym, done], window: { from: '2027-01-04', to: '2027-01-17' } }), ctx)
    expect(view.items.map((i) => [i.day, i.status, i.task.id])).toEqual([
      ['2027-01-04', 'kept', done.id],
      ['2027-01-11', 'pending', occurrenceId('gym', '2027-01-11')],
    ])
  })

  it('fills a weekly habit circles in day order and misses the rest once the week ends', () => {
    const swim = task('swim', { habit: true, habit_target: 3, habit_period: 'week', recurrence: 'every day', due: { date: '2027-01-04' } } as Partial<Task>)
    const tasks = [swim, record('swim', '2027-01-07', { completed_at: noon('2027-01-07') }), record('swim', '2027-01-04', { completed_at: noon('2027-01-04') })]
    const view = linkedPlan(input({ links: [link('habit', 'swim')], tasks, window: { from: '2027-01-04', to: '2027-01-10' } }), { ...ctx, today: '2027-01-11' })
    expect(view.circles.map((c) => [c.day, c.filled, c.status])).toEqual([['2027-01-04', true, 'kept'], ['2027-01-07', true, 'kept'], [null, false, 'missed']])
    const plan = goalPlan('2027-01-10', [], { ...ctx, today: '2027-01-11' }, monday, view)
    expect([plan.weeks[0].kept, plan.weeks[0].counted]).toEqual([2, 3])
  })

  it('places a planned check-in on a circle and counts it there, not on its day', () => {
    const swim = task('swim', { habit: true, habit_target: 2, habit_period: 'week', recurrence: 'every day', due: { date: '2027-01-04' } } as Partial<Task>)
    const planned = record('swim', '2027-01-08', { plan_goal_id: 'g' })
    const view = linkedPlan(input({ links: [link('habit', 'swim')], tasks: [swim, planned], window: { from: '2027-01-04', to: '2027-01-10' } }), ctx)
    expect(view.circles.map((c) => [c.day, c.filled, c.status])).toEqual([['2027-01-08', false, 'pending'], [null, false, 'pending']])
    const plan = goalPlan('2027-01-10', [planned], { ...ctx, today: '2027-01-09' }, monday, view)
    expect(plan.weeks[0].days.find((d) => d.date === '2027-01-08')!.items[0].uncounted).toBe(true)
    // The week's two circles count; the check-in on its day does not count again.
    expect(plan.weeks[0].counted).toBe(2)
  })

  it('places a check-in scheduled elsewhere on a circle, whichever goal planned it', () => {
    const swim = task('swim', { habit: true, habit_target: 2, habit_period: 'week', recurrence: 'every day', due: { date: '2027-01-04' } } as Partial<Task>)
    const other = record('swim', '2027-01-05', { plan_goal_id: 'other' })
    const plain = record('swim', '2027-01-08')
    const view = linkedPlan(input({ links: [link('habit', 'swim')], tasks: [swim, other, plain], window: { from: '2027-01-04', to: '2027-01-10' } }), ctx)
    expect(view.circles.map((c) => [c.day, c.filled, c.status])).toEqual([['2027-01-05', false, 'pending'], ['2027-01-08', false, 'pending']])
  })

  it('puts monthly circles on the month and shows a sub-goal\'s links on its parent', () => {
    const read = task('read', { habit: true, habit_target: 2, habit_period: 'month', recurrence: 'every day', due: { date: '2027-01-04' } } as Partial<Task>)
    const parents = new Map([['child', ['g']]])
    const view = linkedPlan(input({ links: [link('habit', 'read', 'child')], tasks: [read] }), { ...ctx, parents })
    expect(view.circles.map((c) => [c.period, c.from])).toEqual([['month', '2027-01-01'], ['month', '2027-01-01']])
    const plan = goalPlan('2027-01-31', [], ctx, monday, view)
    expect(planMonths(plan.weeks, plan.monthCircles, plan.monthSector)[0].circles).toHaveLength(2)
  })

  it('names a goal and its sub-goals, and its dates', () => {
    expect([...goalFamily('g', new Map([['a', ['g']], ['b', ['a']], ['c', ['x']]]))]).toEqual(['g', 'a', 'b'])
    expect(planWindow({ start_date: null, target_date: '2027-02-01', created_at: noon('2026-12-20') }, dayOf, monday)).toEqual({ from: '2026-12-14', to: '2027-02-01' })
    expect(planWindow({ start_date: null, target_date: null, created_at: 1 }, dayOf)).toBeNull()
  })

  // PR 202 review.
  it('counts a planned check-in of a target habit where no circle covers its day', () => {
    const swim = task('swim', { habit: true, habit_target: 2, habit_period: 'week', recurrence: 'every day', due: { date: '2027-01-04' } } as Partial<Task>)
    const after = record('swim', '2027-01-13', { plan_goal_id: 'g', completed_at: noon('2027-01-13') })
    const view = linkedPlan(input({ links: [link('habit', 'swim')], tasks: [swim, after], window: { from: '2027-01-04', to: '2027-01-10' } }), { ...ctx, today: '2027-01-14' })
    const plan = goalPlan('2027-01-17', [after], { ...ctx, today: '2027-01-14' }, monday, view)
    const row = plan.weeks.flatMap((w) => w.days).find((d) => d.date === '2027-01-13')!.items[0]
    expect(row.uncounted).toBeUndefined()
    expect(plan.weeks[1].kept).toBe(1)
  })

  it('starts the plan at the earliest month with monthly items', () => {
    const read = task('read', { habit: true, habit_target: 2, habit_period: 'month', recurrence: 'every day', due: { date: '2027-01-04' } } as Partial<Task>)
    const march = { ...ctx, today: '2027-03-10' }
    const view = linkedPlan(input({ links: [link('habit', 'read')], tasks: [read], window: { from: '2027-01-04', to: '2027-03-31' } }), march)
    const plan = goalPlan('2027-03-31', [], march, monday, view)
    const months = planMonths(plan.weeks, plan.monthCircles, plan.monthSector)
    expect(months.map((m) => [m.month, m.circles.length])).toEqual([['2027-01', 2], ['2027-02', 2], ['2027-03', 2]])
  })

  it('shows a task planned on one goal under another goal that links it, counted there', () => {
    const band = task('band', { project_id: 'w', due: { date: '2027-01-07' }, plan_goal_id: 'a' })
    const b = linkedPlan(input({ goalId: 'b', links: [link('project', 'w', 'b')], projects: [project('w')], tasks: [band] }), ctx)
    const view = planPeriod({ from: '2027-01-04', to: '2027-01-10' }, ['a', 'b'], [band], ctx, { byGoal: new Map([['b', b]]), weekStartOf: monday })
    expect(view.goals.map((g) => [g.goalId, g.items.length, g.pending])).toEqual([['a', 1, 1], ['b', 1, 1]])
    expect(view.total).toBe(1)
  })

  it('counts a planned check-in on the Plan tab when its circles are not in the range', () => {
    const swim = task('swim', { habit: true, habit_target: 2, habit_period: 'week', recurrence: 'every day', due: { date: '2027-01-04' } } as Partial<Task>)
    const done = record('swim', '2027-01-05', { plan_goal_id: 'g', completed_at: noon('2027-01-05') })
    const l = linkedPlan(input({ links: [link('habit', 'swim')], tasks: [swim, done], window: { from: '2027-01-04', to: '2027-01-10' } }), ctx)
    const day = planPeriod({ from: '2027-01-05', to: '2027-01-05' }, ['g'], [done], ctx, { byGoal: new Map([['g', l]]), weekStartOf: monday })
    expect([day.kept, day.counted]).toEqual([1, 1])
    const week = planPeriod({ from: '2027-01-04', to: '2027-01-10' }, ['g'], [done], ctx, { byGoal: new Map([['g', l]]), weekStartOf: monday })
    expect([week.kept, week.counted]).toEqual([1, 2])
  })

  it('keeps a finite habit\'s last day completed on the series', () => {
    const gym = task('gym', { habit: true, recurrence: 'every day', due: { date: '2027-01-05' }, completed_at: noon('2027-01-05') } as Partial<Task>)
    const view = linkedPlan(input({ links: [link('habit', 'gym')], tasks: [gym] }), ctx)
    expect(view.items.map((i) => [i.day, i.status])).toEqual([['2027-01-04', 'missed'], ['2027-01-05', 'kept']])
  })

  it('stops a graduated target habit\'s circles at its schedule\'s end', () => {
    const swim = task('swim', { habit: true, habit_target: 1, habit_period: 'week', recurrence: 'every day until 2027-01-10', due: { date: '2027-01-04' } } as Partial<Task>)
    const view = linkedPlan(input({ links: [link('habit', 'swim')], tasks: [swim] }), ctx)
    expect(view.circles.map((c) => c.from)).toEqual(['2027-01-04'])
  })

  it('follows a habit\'s lineage past a split, each day on its own piece', () => {
    const root = task('gym', { habit: true, recurrence: 'every day until 2027-01-05', due: { date: '2027-01-04' } } as Partial<Task>)
    const piece = task('gym2', { habit: true, recurrence: 'every day', due: { date: '2027-01-08' }, split_from: { series: 'gym', date: '2027-01-08' } } as Partial<Task>)
    const view = linkedPlan(input({ links: [link('habit', 'gym')], tasks: [root, piece], window: { from: '2027-01-04', to: '2027-01-10' } }), ctx)
    expect(view.items.map((i) => [i.day, i.task.series_id])).toEqual([
      ['2027-01-04', 'gym'], ['2027-01-05', 'gym'], ['2027-01-08', 'gym2'], ['2027-01-09', 'gym2'], ['2027-01-10', 'gym2'],
    ])
  })

  it('counts a moved planned check-in once on the Plan tab', () => {
    const gym = task('gym', { habit: true, recurrence: 'every day', due: { date: '2027-01-04' } } as Partial<Task>)
    const moved = record('gym', '2027-01-05', { due: { date: '2027-01-12' }, plan_goal_id: 'g' })
    const l = linkedPlan(input({ links: [link('habit', 'gym')], tasks: [gym, moved], window: { from: '2027-01-04', to: '2027-01-06' } }), ctx)
    const view = planPeriod({ from: '2027-01-04', to: '2027-01-17' }, ['g'], [moved], ctx, { byGoal: new Map([['g', l]]), weekStartOf: monday })
    expect(view.days.flatMap((d) => d.items).filter((i) => i.task.id === moved.id).map((i) => i.day)).toEqual(['2027-01-12'])
  })

  it('plans a circle\'s day on the piece that owns it, and its check-in counts on the circle', () => {
    const swim = task('swim', { habit: true, habit_target: 2, habit_period: 'week', recurrence: 'every day until 2027-01-06', due: { date: '2027-01-04' } } as Partial<Task>)
    const next = task('swim2', { habit: true, habit_target: 2, habit_period: 'week', recurrence: 'every day', due: { date: '2027-01-07' }, split_from: { series: 'swim', date: '2027-01-07' } } as Partial<Task>)
    const planned = record('swim2', '2027-01-08', { plan_goal_id: 'g' })
    const view = linkedPlan(input({ links: [link('habit', 'swim')], tasks: [swim, next, planned], window: { from: '2027-01-04', to: '2027-01-10' } }), ctx)
    expect(view.circles).toHaveLength(2)
    expect([pieceOn(view.circles[1], '2027-01-05'), pieceOn(view.circles[1], '2027-01-09')]).toEqual(['swim', 'swim2'])
    const plan = goalPlan('2027-01-10', [planned], ctx, monday, view)
    expect(plan.weeks[0].days.find((d) => d.date === '2027-01-08')!.items[0].uncounted).toBe(true)
  })

  it('draws a lineage once when a goal and its sub-goal link different pieces', () => {
    const swim = task('swim', { habit: true, habit_target: 2, habit_period: 'week', recurrence: 'every day until 2027-01-06', due: { date: '2027-01-04' } } as Partial<Task>)
    const next = task('swim2', { habit: true, habit_target: 2, habit_period: 'week', recurrence: 'every day', due: { date: '2027-01-07' }, split_from: { series: 'swim', date: '2027-01-07' } } as Partial<Task>)
    const parents = new Map([['child', ['g']]])
    const view = linkedPlan(input({ links: [link('habit', 'swim'), link('habit', 'swim2', 'child')], tasks: [swim, next], window: { from: '2027-01-04', to: '2027-01-10' } }), { ...ctx, parents })
    expect(view.circles).toHaveLength(2)
  })

  it('counts a week\'s circles in a week the month cuts', () => {
    const swim = task('swim', { habit: true, habit_target: 2, habit_period: 'week', recurrence: 'every day', due: { date: '2027-01-04' } } as Partial<Task>)
    const l = linkedPlan(input({ links: [link('habit', 'swim')], tasks: [swim], window: { from: '2027-01-04', to: '2027-01-10' } }), ctx)
    const links = { byGoal: new Map([['g', l]]), weekStartOf: monday }
    const view = planPeriod({ from: '2027-01-04', to: '2027-01-06' }, ['g'], [], ctx, links, { from: '2027-01-04', to: '2027-01-10' })
    expect([view.goals[0].circles.length, view.goals[0].pending, view.pending, view.total]).toEqual([2, 2, 2, 2])
  })

  it('fills a shared week\'s circle from a piece before the goal\'s window', () => {
    const swim = task('swim', { habit: true, habit_target: 2, habit_period: 'week', recurrence: 'every day until 2027-01-06', due: { date: '2027-01-04' } } as Partial<Task>)
    const next = task('swim2', { habit: true, habit_target: 2, habit_period: 'week', recurrence: 'every day', due: { date: '2027-01-07' }, split_from: { series: 'swim', date: '2027-01-07' } } as Partial<Task>)
    const done = record('swim', '2027-01-05', { completed_at: noon('2027-01-05') })
    const view = linkedPlan(input({ links: [link('habit', 'swim2')], tasks: [swim, next, done], window: { from: '2027-01-07', to: '2027-01-10' } }), ctx)
    expect(view.circles.map((c) => [c.day, c.filled])).toEqual([['2027-01-05', true], [null, false]])
  })

  it('counts a split week\'s circles once over two goals starting either side of the split', () => {
    const swim = task('swim', { habit: true, habit_target: 2, habit_period: 'week', recurrence: 'every day until 2027-01-06', due: { date: '2027-01-04' } } as Partial<Task>)
    const next = task('swim2', { habit: true, habit_target: 2, habit_period: 'week', recurrence: 'every day', due: { date: '2027-01-07' }, split_from: { series: 'swim', date: '2027-01-07' } } as Partial<Task>)
    const tasks = [swim, next]
    const a = linkedPlan(input({ links: [link('habit', 'swim')], tasks, window: { from: '2027-01-04', to: '2027-01-10' } }), ctx)
    const b = linkedPlan(input({ goalId: 'h', links: [link('habit', 'swim', 'h')], tasks, window: { from: '2027-01-07', to: '2027-01-10' } }), ctx)
    const view = planPeriod({ from: '2027-01-04', to: '2027-01-10' }, ['g', 'h'], [], ctx, { byGoal: new Map([['g', a], ['h', b]]), weekStartOf: monday })
    expect([view.pending, view.total]).toEqual([2, 2])
  })

  it('keeps a week\'s and a month\'s circles apart when a split changes the period on a shared day', () => {
    const swim = task('swim', { habit: true, habit_target: 1, habit_period: 'week', recurrence: 'every day until 2027-02-04', due: { date: '2027-01-04' } } as Partial<Task>)
    const next = task('swim2', { habit: true, habit_target: 1, habit_period: 'month', recurrence: 'every day', due: { date: '2027-02-05' }, split_from: { series: 'swim', date: '2027-02-05' } } as Partial<Task>)
    const l = linkedPlan(input({ links: [link('habit', 'swim')], tasks: [swim, next], window: { from: '2027-02-01', to: '2027-02-28' } }), ctx)
    const view = planPeriod({ from: '2027-02-01', to: '2027-02-28' }, ['g'], [], ctx, { byGoal: new Map([['g', l]]), weekStartOf: monday })
    expect(l.circles.map((c) => [c.period, c.from])).toEqual(expect.arrayContaining([['week', '2027-02-01'], ['month', '2027-02-01']]))
    expect(view.total).toBe(l.circles.length)
  })

  it('shows a check-in moved on one goal\'s plan once, under both goals that link its habit', () => {
    const gym = task('gym', { habit: true, recurrence: 'every day', due: { date: '2027-01-04' } } as Partial<Task>)
    const moved = record('gym', '2027-01-05', { due: { date: '2027-01-07' }, plan_goal_id: 'g', completed_at: noon('2027-01-07') })
    const w = { from: '2027-01-04', to: '2027-01-06' }
    const a = linkedPlan(input({ links: [link('habit', 'gym')], tasks: [gym, moved], window: w }), ctx)
    const b = linkedPlan(input({ goalId: 'h', links: [link('habit', 'gym', 'h')], tasks: [gym, moved], window: w }), ctx)
    const view = planPeriod({ from: '2027-01-04', to: '2027-01-10' }, ['g', 'h'], [moved], ctx, { byGoal: new Map([['g', a], ['h', b]]), weekStartOf: monday })
    expect(view.days.flatMap((d) => d.items).filter((i) => i.task.id === moved.id).map((i) => i.day)).toEqual(['2027-01-07'])
    expect(view.goals.map((g) => [g.goalId, g.items.filter((i) => i.task.id === moved.id).map((i) => i.day)])).toEqual([['g', ['2027-01-07']], ['h', ['2027-01-07']]])
    expect(view.kept).toBe(1)
  })

  it('keeps a check-in moved into the next week under a goal that only links its habit', () => {
    const gym = task('gym', { habit: true, recurrence: 'every day', due: { date: '2027-01-04' } } as Partial<Task>)
    const moved = record('gym', '2027-01-05', { due: { date: '2027-01-12' }, plan_goal_id: 'g', completed_at: noon('2027-01-12') })
    const w = { from: '2027-01-11', to: '2027-01-17' }
    const a = linkedPlan(input({ links: [link('habit', 'gym')], tasks: [gym, moved], window: w }), ctx)
    const b = linkedPlan(input({ goalId: 'h', links: [link('habit', 'gym', 'h')], tasks: [gym, moved], window: w }), ctx)
    const view = planPeriod(w, ['g', 'h'], [moved], ctx, { byGoal: new Map([['g', a], ['h', b]]), weekStartOf: monday })
    expect(view.goals.map((g) => [g.goalId, g.items.filter((i) => i.task.id === moved.id).map((i) => i.day)])).toEqual([['g', ['2027-01-12']], ['h', ['2027-01-12']]])
    expect(view.kept).toBe(1)
  })

  it('adds a check-in planned on another goal only inside the linking goal\'s dates', () => {
    const gym = task('gym', { habit: true, recurrence: 'every day', due: { date: '2027-01-04' } } as Partial<Task>)
    const feb = record('gym', '2027-02-01', { plan_goal_id: 'h' })
    const all = [gym, feb]
    const a = linkedPlan(input({ links: [link('habit', 'gym')], tasks: all, window: { from: '2027-01-04', to: '2027-01-10' } }), ctx)
    const b = linkedPlan(input({ goalId: 'h', links: [link('habit', 'gym', 'h')], tasks: all, window: { from: '2027-01-25', to: '2027-02-28' } }), ctx)
    const view = planPeriod({ from: '2027-02-01', to: '2027-02-07' }, ['g', 'h'], [feb], ctx, { byGoal: new Map([['g', a], ['h', b]]), weekStartOf: monday })
    const under = (goal: string) => view.goals.find((g) => g.goalId === goal)?.items.filter((i) => i.task.id === feb.id).map((i) => i.day) ?? []
    expect([under('g'), under('h')]).toEqual([[], ['2027-02-01']])
  })

  it('shows a target habit\'s check-in placed by another goal on its day, counted once by the circle (goal-plans: the habit shows on that day)', () => {
    const gym = task('gym', { habit: true, habit_target: 4, habit_period: 'week', recurrence: 'every day', due: { date: '2027-01-04' } } as Partial<Task>)
    const placed = record('gym', today, { plan_goal_id: 'other' })
    const done = record('gym', '2027-01-05', { plan_goal_id: 'other', completed_at: noon('2027-01-05') })
    // Done without being planned: it fills a circle, with no row of its own.
    const unplanned = record('gym', '2027-01-04', { completed_at: noon('2027-01-04') })
    const w = { from: '2027-01-04', to: '2027-01-10' }
    const linked = linkedPlan(input({ links: [link('habit', 'gym')], tasks: [gym, placed, done, unplanned], window: w }), ctx)
    const view = goalPlan('2027-01-10', [], ctx, monday, linked)
    const rows = view.weeks[0].days.flatMap((d) => d.items.map((i) => [d.date, i.task.id, i.status, !!i.uncounted]))
    expect(rows).toEqual([['2027-01-05', done.id, 'kept', true], [today, placed.id, 'pending', true]])
    // The week's four circles alone count: two kept, two pending.
    expect([view.weeks[0].kept, view.weeks[0].counted]).toEqual([2, 4])
  })
})
