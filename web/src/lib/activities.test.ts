// Activities (OpenSpec change activities, tasks 3.1): logging plans, input and name matching.
import { describe, expect, it } from 'vitest'
import { activityGoalValues, activityReadings, matchActivity, parseActivityInput, planActivityLog, dayTotals } from './activities'
import { measureReadings, measureValueAt } from './measures'
import { activityStatGroups } from './activityStatGroups'
import vectors from './activities.vectors.json'
import { tallyId } from './habitAmounts'
import { OP_DEFAULTS } from '../generated/opSchema'
import type { Effect, GoalMetricEntry, HabitTally, Measure, Stat, Task } from './types'

const today = '2026-12-15'
function activity(id: string, title: string, step = 1): Task {
  return { ...OP_DEFAULTS.task, id, title, habit: true, habit_activity: true, habit_step: step, _clock: {} } as Task
}
const choc = activity('choc', 'Chocolate', 20)

it('keeps catalog order under No stat when a hold no longer counts or the target is not a live stat', () => {
  const tea = activity('tea', 'Tea')
  const stat = { ...OP_DEFAULTS.stat, id: 's', title: 'Strength', kind: 'measured', measure_id: 'm', read: 'average', _clock: {} } as Stat
  const effect = { ...OP_DEFAULTS.effect, target_id: 's', target_kind: 'stat', source_id: 'tea', source_kind: 'activity', holds: true, _clock: {} } as Effect
  const measure = { ...OP_DEFAULTS.measure, id: 'm', kind: 'read', _clock: {} } as Measure
  const effects = [effect, { ...effect, source_id: 'choc', holds: false, amount: 2, target_kind: 'goal' as const }]
  const groups = (s: Stat) => activityStatGroups([tea, choc], [s], effects, [measure]).map((g) => [g.stat?.title, g.activities.map((a) => a.title)])
  expect(groups(stat)).toEqual([[undefined, ['Tea', 'Chocolate']]])
  expect(groups({ ...stat, read: 'estimate' })).toEqual([['Strength', ['Tea']], [undefined, ['Chocolate']]])
  expect(groups({ ...stat, read: 'estimate', deleted_at: 1 })).toEqual([[undefined, ['Tea', 'Chocolate']]])
})

/** Applies a plan's tally writes to a device's rows, as sync would. */
function apply(tallies: HabitTally[], plan: ReturnType<typeof planActivityLog>): HabitTally[] {
  if (!plan) throw new Error('no plan')
  const out = [...tallies]
  for (const c of plan.changes) {
    const i = out.findIndex((x) => x.id === c.entityId)
    if (i >= 0) out[i] = { ...out[i], ...c.patch } as HabitTally
    else out.push({ id: c.entityId, _clock: {}, ...c.patch } as HabitTally)
  }
  return out
}

describe('planActivityLog', () => {
  it('one tap logs the usual serving to the device\'s own tally, with no check-in', () => {
    const plan = planActivityLog(choc, [], today, { add: 20 }, 'phone', 1, today, 'one')!
    expect(plan.total).toBe(20)
    expect(plan.changes).toEqual([{ entity: 'habit_tally', entityId: tallyId('choc', today, 'phone:log:one'), patch: { series_id: 'choc', date: today, device: 'phone:log:one', count: 20, created_at: 1, deleted_at: null } }])
  })

  it('two devices offline both count: 20 g and 45 g make 65 g', () => {
    const phone = apply([], planActivityLog(choc, [], today, { add: 20 }, 'phone', 1, today, 'one'))
    const laptop = apply([], planActivityLog(choc, [], today, { add: 45 }, 'laptop', 1, today, 'one'))
    expect(dayTotals('choc', [...phone, ...laptop]).get(today)).toBe(65)
  })

  it('refuses zero, a negative amount, a future day and a habit', () => {
    expect(planActivityLog(choc, [], today, { add: 0 }, 'phone', 1, today, 'one')).toBeNull()
    expect(planActivityLog(choc, [], today, { add: -5 }, 'phone', 1, today, 'one')).toBeNull()
    expect(planActivityLog(choc, [], '2026-12-16', { add: 5 }, 'phone', 1, today, 'one')).toBeNull()
    expect(planActivityLog({ ...choc, habit_activity: false }, [], today, { add: 5 }, 'phone', 1, today, 'one')).toBeNull()
  })

  it('setting a day\'s total never takes the own tally below zero', () => {
    let rows = apply([], planActivityLog(choc, [], today, { add: 45 }, 'laptop', 1, today, 'one'))
    rows = apply(rows, planActivityLog(choc, rows, today, { add: 20 }, 'phone', 1, today, 'one'))
    const plan = planActivityLog(choc, rows, today, { exact: 10 }, 'phone', 2, today, 'one')!
    expect(plan.total).toBe(45)
    expect(plan.added).toBe(-20)
    const clear = planActivityLog(choc, apply(rows, plan), today, { exact: 50 }, 'phone', 3, today, 'one')!
    expect(clear.total).toBe(50)
  })
})

describe('parseActivityInput', () => {
  it('reads a name, an amount and an optional unit', () => {
    expect(parseActivityInput('choc 45')).toEqual({ name: 'choc', amount: 45 })
    expect(parseActivityInput('choc 45g')).toEqual({ name: 'choc', amount: 45 })
    expect(parseActivityInput('  Takeaway ')).toEqual({ name: 'Takeaway', amount: null })
    expect(parseActivityInput('ice cream 1,5 kg')).toEqual({ name: 'ice cream', amount: 1.5 })
  })
})

describe('matchActivity', () => {
  const all = [choc, activity('chores', 'Chores'), activity('take', 'Takeaway'), activity('ice', 'Ice cream')]
  it('an exact name wins, then one prefix or word match', () => {
    expect(matchActivity('chocolate', all)).toEqual({ activity: choc })
    expect(matchActivity('choc', all)).toEqual({ activity: choc })
    expect(matchActivity('cream', all)).toEqual({ activity: all[3] })
  })
  it('names the matches of an ambiguous name, and refuses none', () => {
    expect(matchActivity('ch', all)).toEqual({ error: 'ambiguous', names: ['Chocolate', 'Chores'] })
    expect(matchActivity('gym', all)).toEqual({ error: 'none' })
  })
})

describe('activity amounts (shared vectors with internal/measures)', () => {
  type V = {
    name: string; activities: { id: string; title: string; deleted?: boolean }[]
    effects: { source_id: string; target_kind: string; target_id: string; amount: number; deleted?: boolean }[]
    tallies: { series_id: string; date: string; device: string; count: number }[]
    readings?: { date: string; value: number; mode: string; created_at: number }[]
    target: string; kind: 'measure' | 'goal'; value?: number; days?: Record<string, number>
  }
  for (const v of vectors as V[]) {
    it(v.name, () => {
      const tasks = v.activities.map((a) => ({ ...activity(a.id, a.title), deleted_at: a.deleted ? 1 : null }))
      const effects = v.effects.map((e, i) => ({ id: `e${i}`, source_kind: 'activity', position: i, created_at: i, ...e, deleted_at: e.deleted ? 1 : null, _clock: {} }) as Effect)
      const tallies = v.tallies.map((x) => ({ id: tallyId(x.series_id, x.date, x.device), ...x, created_at: 0, deleted_at: null, _clock: {} }) as HabitTally)
      if (v.kind === 'goal') {
        const days = Object.fromEntries([...activityGoalValues(v.target, effects, tasks, tallies)].map(([d, list]) => [d, list[0]]))
        expect(days).toEqual(v.days)
        return
      }
      const measure = { id: v.target, kind: 'counted', deleted_at: null } as Measure
      const own = (v.readings ?? []).map((r, i) => ({ id: `r${i}`, goal_id: '', measure_id: v.target, note: '', deleted_at: null, _clock: {}, ...r }) as GoalMetricEntry)
      const readings = measureReadings(v.target, [], [...own, ...activityReadings([measure], effects, tasks, tallies)])
      expect(measureValueAt('counted', readings)).toBeCloseTo(v.value!, 9)
    })
  }
})
