// Calendar breakdowns of a stat (fork change stat-breakdown-periods).
import { describe, expect, it } from 'vitest'
import { addDaysISO } from './dateParts'
import { activityBreakdown } from './activityBreakdown'
import { levelOn, periodChange, periodOf, rangeBreakdown, stepPeriod } from './statPeriod'
import { statChart } from './goalChart'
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

it('keeps counted zeroes distinct from excluded logs and expires readings by date', () => {
  const amounts = new Map([['2026-12-10', 2], ['2026-12-12', 9]])
  const confirmed = new Set(['2026-12-10', '2026-12-11'])
  const view = { stat: { window_days: 3, zero: 0, hundred: 2 }, activityWindow: { amounts, confirmed, unit: 'cups' } }
  const read = (end: string) => activityBreakdown(view, end, '2026-12-15')
  expect(read('2026-12-12')).toMatchObject({ count: 2, sum: 2, rate: 1, score: 50, rows: [
    { date: '2026-12-12', included: false, amount: 9 },
    { date: '2026-12-11', included: true, amount: 0 },
    { date: '2026-12-10', included: true, amount: 2 },
  ] })
  amounts.set('2026-12-10', 4)
  expect(read('2026-12-12')?.score).toBe(100)
  expect(read('2026-12-13')).toMatchObject({ count: 1, rate: 0, score: 0 })
  expect(read('2026-12-14')).toMatchObject({ count: 0, rate: null, score: null })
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

describe('rangeBreakdown of composites', () => {
  const range = { start: '2026-12-14', end: '2026-12-20' }
  const effort = (id: string, levels: [string, number][], parts: [string, string, number][] = []) => ({
    stat: { id, kind: 'effort', baseline: 50 } as Stat,
    levels: levels.map(([date, level]) => ({ date, level })),
    parts: new Map(parts.map(([date, effectId, points]) => [date, [{ effectId, points, count: 1 }]])),
    effects: [], summary: { level: levels.at(-1)?.[1] ?? null },
  }) as unknown as StatView
  const link = (id: string, source: string) => ({ id, source_kind: 'stat', source_id: source, target_kind: 'stat', weight: 1 }) as Effect
  const composite = (id: string, links: Effect[], levels: [string, number][]) => ({ ...effort(id, levels), stat: { id, kind: 'composite', baseline: 0 } as Stat, effects: links }) as StatView
  const gym = { id: 'g', source_kind: 'task', source_id: 'gym' } as Effect

  it('survives a self-link and a cycle between composites', () => {
    const fit = effort('fit', [['2026-12-13', 50], ['2026-12-16', 60]], [['2026-12-15', 'g', 10]])
    const a = composite('a', [link('l1', 'fit'), link('l2', 'a'), link('l3', 'b')], [['2026-12-13', 50], ['2026-12-16', 60]])
    const b = composite('b', [link('l4', 'a')], [['2026-12-13', 50], ['2026-12-16', 60]])
    const views = new Map([['fit', fit], ['a', a], ['b', b]])
    const out = rangeBreakdown(a, views, new Map([['g', gym]]), range, '2026-12-16')
    expect(out.parts.some((p) => p.source === 'gym')).toBe(true)
    expect(rangeBreakdown(b, views, new Map([['g', gym]]), range, '2026-12-16').change).toBe(10)
  })

  it('weights only members with a level by the period end', () => {
    const fit = effort('fit', [['2026-12-13', 50], ['2026-12-16', 60]], [['2026-12-15', 'g', 10]])
    const late = effort('late', [['2026-12-25', 40]])
    const c = composite('c', [link('l1', 'fit'), link('l2', 'late')], [['2026-12-13', 50], ['2026-12-16', 60]])
    const out = rangeBreakdown(c, new Map([['fit', fit], ['late', late]]), new Map([['g', gym]]), range, '2026-12-26')
    expect(out.parts.map((p) => Math.round(p.points))).toEqual([10])
    expect(out.other).toBe(0)
  })
})

describe('rangeBreakdown on a composite\'s first day', () => {
  it('starts from the members\' baselines, so the parts add up', () => {
    const gym = { id: 'g', source_kind: 'task', source_id: 'gym' } as Effect
    const fit = { stat: { id: 'fit', kind: 'effort', baseline: 50 } as Stat, levels: [{ date: '2026-12-14', level: 60 }],
      parts: new Map([['2026-12-14', [{ effectId: 'g', points: 10, count: 1 }]]]), effects: [], summary: { level: 60 } } as unknown as StatView
    const link = { id: 'l', source_kind: 'stat', source_id: 'fit', target_kind: 'stat', weight: 1 } as Effect
    const c = { stat: { id: 'c', kind: 'composite', baseline: 0 } as Stat, levels: [{ date: '2026-12-14', level: 60 }], parts: new Map(), effects: [link], summary: { level: 60 } } as unknown as StatView
    const out = rangeBreakdown(c, new Map([['fit', fit]]), new Map([['g', gym]]), { start: '2026-12-14', end: '2026-12-20' }, '2026-12-16')
    expect(out.change).toBe(10)
    expect(out.parts.map((p) => p.points)).toEqual([10])
    expect(out.other).toBe(0)
  })
})

describe('rangeBreakdown of a nested composite in an earlier period', () => {
  it('leaves out a member whose first level comes after the period', () => {
    const gym = { id: 'g', source_kind: 'task', source_id: 'gym' } as Effect
    const effort = (id: string, baseline: number, levels: [string, number][], parts: [string, number][] = []) => ({
      stat: { id, kind: 'effort', baseline } as Stat, levels: levels.map(([date, level]) => ({ date, level })),
      parts: new Map(parts.map(([date, points]) => [date, [{ effectId: 'g', points, count: 1 }]])), effects: [], summary: { level: levels.at(-1)?.[1] ?? null },
    }) as unknown as StatView
    const link = (source: string) => ({ id: source, source_kind: 'stat', source_id: source, target_kind: 'stat', weight: 1 }) as Effect
    const composite = (id: string, links: Effect[], levels: [string, number][]) => ({ stat: { id, kind: 'composite', baseline: 0 } as Stat,
      levels: levels.map(([date, level]) => ({ date, level })), parts: new Map(), effects: links, summary: { level: levels.at(-1)?.[1] ?? null } }) as unknown as StatView
    const fit = effort('fit', 50, [['2026-12-14', 60]], [['2026-12-14', 10]])
    const late = effort('late', 0, [['2026-12-25', 0]])
    const inner = composite('inner', [link('fit'), link('late')], [['2026-12-14', 60], ['2026-12-25', 30]])
    const outer = composite('outer', [link('inner')], [['2026-12-14', 60], ['2026-12-25', 30]])
    const views = new Map([['fit', fit], ['late', late], ['inner', inner], ['outer', outer]])
    const out = rangeBreakdown(outer, views, new Map([['g', gym]]), { start: '2026-12-14', end: '2026-12-20' }, '2026-12-26')
    expect(out.change).toBe(10)
    expect(out.other).toBe(0)
  })
})

describe('rangeBreakdown through layers of shared members', () => {
  it('works each stat out once, whatever the number of paths to it', () => {
    const gym = { id: 'g', source_kind: 'task', source_id: 'gym' } as Effect
    const views = new Map<string, StatView>()
    const levels = [{ date: '2026-12-13', level: 50 }, { date: '2026-12-16', level: 60 }]
    views.set('fit', { stat: { id: 'fit', kind: 'effort', baseline: 50 } as Stat, levels,
      parts: new Map([['2026-12-15', [{ effectId: 'g', points: 10, count: 1 }]]]), effects: [], summary: { level: 60 } } as unknown as StatView)
    // 30 layers of two composites, each made of both composites below: 2^30 paths to Fitness.
    let below = ['fit', 'fit']
    for (let layer = 0; layer < 30; layer++) {
      const ids = [`a${layer}`, `b${layer}`]
      for (const id of ids) {
        const links = below.map((source, i) => ({ id: `${id}-${i}`, source_kind: 'stat', source_id: source, target_kind: 'stat', weight: 1 }) as Effect)
        views.set(id, { stat: { id, kind: 'composite', baseline: 0 } as Stat, levels, parts: new Map(), effects: links, summary: { level: 60 } } as unknown as StatView)
      }
      below = ids
    }
    const out = rangeBreakdown(views.get('a29')!, views, new Map([['g', gym]]), { start: '2026-12-14', end: '2026-12-20' }, '2026-12-16')
    expect(out.change).toBe(10)
    expect(Math.round(out.parts.reduce((n, p) => n + p.points, 0))).toBe(10)
  })
})


describe('the page period (stat-page-periods)', () => {
  it('keeps historical points without reporting an expired score today', () => {
    const c = statChart([{ date: '2026-01-01', value: 50 }, { date: '2026-01-03', value: 70 }], '2026-01-04', 7, [])
    expect(c.status.now).toBeNull()
    expect(c.actual).toHaveLength(2)
  })
  const levels = [
    { date: '2026-12-13', level: 50 }, { date: '2026-12-14', level: 52 }, { date: '2026-12-15', level: 49 },
    { date: '2026-12-16', level: 55 }, { date: '2026-12-17', level: 56 },
  ]
  const of = (kind: 'effort' | 'measured', ls: typeof levels, baseline = 50) =>
    ({ stat: { id: kind, kind, baseline } as Stat, levels: ls, parts: new Map(), effects: [] } as unknown as StatView)
  const none = new Map<string, StatView>()
  it('does not carry expired activity scores into a gap or across the start of a period', () => {
    const rate = of('measured', [{ date: '2026-01-01', level: 50 }, { date: '2026-01-20', level: 100 }])
    rate.stat.activity_id = 'veg'
    const range = { start: '2026-01-14', end: '2026-01-20' }
    expect(periodChange(rate, none, range, '2026-01-19')).toBeNull()
    expect(periodChange(rate, none, range, range.end)).toBe(0)
    expect(rangeBreakdown(rate, none, new Map(), range, range.end).parts).toEqual([])
  })
  it('a member\'s change is its level at the end against where it stood before the period', () => {
    expect(periodChange(of('measured', levels), none, { start: '2026-12-15', end: '2026-12-15' }, '2026-12-17')).toBe(-3)
    expect(periodChange(of('measured', levels), none, { start: '2026-12-14', end: '2026-12-20' }, '2026-12-17')).toBe(6)
    // A measured stat with no level before the period: from its first level in it.
    expect(periodChange(of('measured', levels), none, { start: '2026-12-01', end: '2026-12-31' }, '2026-12-17')).toBe(6)
    expect(periodChange(of('measured', []), none, { start: '2026-12-14', end: '2026-12-20' }, '2026-12-17')).toBeNull()
  })
  it('an effort stat made in the period starts at its baseline', () => {
    // Baseline 50, −2 on its first day: the period shows −2, not nothing.
    expect(periodChange(of('effort', [{ date: '2026-12-15', level: 48 }]), none, { start: '2026-12-14', end: '2026-12-20' }, '2026-12-17')).toBe(-2)
  })
  it('a period on its first day keeps its own start', () => {
    const c = statChart([{ date: '2026-12-01', value: 50 }], '2026-12-01', 28, [], { start: '2026-12-01', end: '2026-12-31' })
    expect([c.start, c.end, c.today]).toEqual(['2026-12-01', '2026-12-02', '2026-12-01'])
  })
  it('an earlier period has no today on the chart', () => {
    const c = statChart(levels.map((l) => ({ date: l.date, value: l.level })), '2026-12-17', 28, [], { start: '2026-12-07', end: '2026-12-13' })
    expect([c.end, c.today]).toEqual(['2026-12-13', null])
  })
  it('the chart spans the chosen period, to today at most', () => {
    const c = statChart(levels.map((l) => ({ date: l.date, value: l.level })), '2026-12-17', 28, [], { start: '2026-12-14', end: '2026-12-20' })
    expect([c.start, c.end]).toEqual(['2026-12-14', '2026-12-17'])
    expect(c.actual.map((p) => p.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'])
  })
})
