// Calendar breakdowns of a stat (fork change stat-breakdown-periods).
import { describe, expect, it } from 'vitest'
import { addDaysISO } from './dateParts'
import { levelOn, periodOf, rangeBreakdown, stepPeriod } from './statPeriod'
import type { StatView } from './statViews'
import type { Effect, Stat } from './types'

const monday = (iso: string) => {
  const back = (new Date(iso + 'T12:00:00Z').getUTCDay() + 6) % 7
  return addDaysISO(iso, -back)
}

describe('periodOf and stepPeriod', () => {
  it('finds the calendar day, week and month', () => {
    expect(periodOf('day', '2026-12-20')).toEqual({ start: '2026-12-20', end: '2026-12-20' })
    expect(periodOf('week', '2026-12-20', monday)).toEqual({ start: '2026-12-14', end: '2026-12-20' })
    expect(periodOf('month', '2026-12-20')).toEqual({ start: '2026-12-01', end: '2026-12-31' })
    expect(periodOf('month', '2028-02-10')).toEqual({ start: '2028-02-01', end: '2028-02-29' })
  })
  it('steps across a year', () => {
    expect(stepPeriod('month', periodOf('month', '2026-12-20'), 1)).toEqual({ start: '2027-01-01', end: '2027-01-31' })
    expect(stepPeriod('week', periodOf('week', '2027-01-02', monday), -1, monday)).toEqual({ start: '2026-12-21', end: '2026-12-27' })
  })
})

describe('levelOn', () => {
  const levels = [{ date: '2026-12-10', level: 40 }, { date: '2026-12-12', level: 45 }]
  it('reads the last level on or before the day', () => {
    expect(levelOn(levels, '2026-12-09')).toBeNull()
    expect(levelOn(levels, '2026-12-11')).toBe(40)
    expect(levelOn(levels, '2026-12-30')).toBe(45)
  })
})

describe('rangeBreakdown', () => {
  const stat = { id: 'n', kind: 'effort', baseline: 50 } as Stat
  const pizza = { id: 'e1', source_kind: 'task', source_id: 'pizza' } as Effect
  const salad = { id: 'e2', source_kind: 'task', source_id: 'salad' } as Effect
  const levels = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'].map((date, i) => ({ date, level: [50, 47, 50, 49.5][i] }))
  const parts = new Map([
    ['2026-12-14', [{ effectId: 'e1', points: -3, count: 1 }]],
    ['2026-12-15', [{ effectId: 'e2', points: 2, count: 1 }, { effectId: 'e2', points: 1, count: 1 }]],
  ])
  const view = { stat, levels, parts, effects: [], summary: { level: 49.5 } } as unknown as StatView
  const byEffect = new Map([[pizza.id, pizza], [salad.id, salad]])

  it('sums each source over the period and leaves the rest to the drift', () => {
    const b = rangeBreakdown(view, new Map([['n', view]]), byEffect, { start: '2026-12-14', end: '2026-12-20' }, '2026-12-16')
    expect(b.change).toBe(-0.5)
    expect(b.parts.map((p) => [p.source, p.count, p.points])).toEqual([['pizza', 1, -3], ['salad', 2, 3]])
    expect(b.drift).toBe(-0.5)
  })
  it('reads one day', () => {
    const b = rangeBreakdown(view, new Map(), byEffect, { start: '2026-12-15', end: '2026-12-15' }, '2026-12-16')
    expect(b.change).toBe(3)
    expect(b.parts).toHaveLength(1)
  })
  it('is empty for a period after today or before the stat', () => {
    expect(rangeBreakdown(view, new Map(), byEffect, { start: '2026-12-21', end: '2026-12-27' }, '2026-12-16').change).toBe(0)
    expect(rangeBreakdown(view, new Map(), byEffect, { start: '2026-11-01', end: '2026-11-30' }, '2026-12-16').parts).toEqual([])
  })
})
