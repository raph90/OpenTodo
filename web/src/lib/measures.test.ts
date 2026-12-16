import { describe, expect, it } from 'vitest'
import vectors from './measures.vectors.json'
import { formatMeasure, isHabitNumber, measureValueAt, parseMeasure, readingsOf, withMeasureUnits } from './measures'
import type { Goal, GoalMetricEntry, Measure } from './types'

const entry = (over: Partial<GoalMetricEntry>, i = 0): GoalMetricEntry => ({
  id: `e${i}`, goal_id: '', date: null, value: 0, note: '', measure_id: 'm', mode: '', position: 0,
  created_at: i, deleted_at: null, _clock: {}, ...over,
})

const measure = (over: Partial<Measure> = {}): Measure => ({
  id: 'm', title: 'M', unit: '', icon: null, direction: 'up', kind: 'read', format: 'number', places: 1,
  auto_source: '', auto_scope_kind: '', auto_scope_id: null, auto_target_id: null, auto_match: '',
  position: 0, created_at: 0, deleted_at: null, _clock: {}, ...over,
})

describe('measure vectors', () => {
  for (const c of vectors.values) {
    it(`value: ${c.name}`, () => {
      const rs = c.readings
        .map((r, i) => entry({ date: r.date, value: r.value, mode: (r as { mode?: string }).mode ?? '', created_at: (r as { created_at?: number }).created_at ?? i }, i))
        .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.created_at - b.created_at)
      expect(measureValueAt(c.kind, rs, (c as { date?: string }).date)).toBe(c.expect)
    })
  }
  for (const c of vectors.format) {
    it(`format: ${c.name}`, () => {
      expect(formatMeasure({ unit: c.unit, format: c.format, places: c.places }, c.value, c.locale)).toBe(c.expect)
    })
  }
  for (const c of vectors.parse) {
    it(`parse: ${c.name}`, () => {
      expect(parseMeasure({ unit: c.unit, format: c.format }, c.text, c.locale)).toBe(c.expect)
    })
  }
})

describe('readingsOf', () => {
  const goal = { id: 'g', metric_kind: 'latest', metric_measure_id: 'm' }
  const entries = [
    entry({ date: '2026-12-01', value: 3000, mode: 'set' }, 1),
    entry({ date: '2026-12-02', value: 50 }, 2),
    entry({ goal_id: 'old', measure_id: null, date: '2026-11-01', value: 9 }, 3),
  ]

  it('reads a counted measure as its running value for a level goal', () => {
    expect(readingsOf(goal, entries, [measure({ kind: 'counted' })]).map((e) => e.value)).toEqual([3000, 3050])
  })

  it('reads amounts for a total goal', () => {
    expect(readingsOf({ ...goal, metric_kind: 'total' }, entries, [measure({ kind: 'counted' })]).map((e) => e.value)).toEqual([3000, 50])
  })

  it('reads the goal\'s entries logged without a measure, as by an older client', () => {
    const stray = entry({ goal_id: 'g', measure_id: null, date: '2026-12-03', value: 7 }, 4)
    expect(readingsOf(goal, [...entries, stray], [measure()]).map((e) => e.value)).toEqual([3000, 50, 7])
  })

  it('hides the readings of a deleted measure', () => {
    expect(readingsOf(goal, entries, [measure({ deleted_at: 5 })])).toEqual([])
  })

  it('falls back to the goal\'s own entries before the upgrade or before the measure arrives', () => {
    expect(readingsOf({ ...goal, id: 'old', metric_measure_id: null }, entries, []).map((e) => e.value)).toEqual([9])
    expect(readingsOf({ ...goal, id: 'old' }, entries, []).map((e) => e.value)).toEqual([9])
  })

  it('gives a habit number no entries', () => {
    expect(isHabitNumber('habit:t1:streak')).toBe(true)
    expect(readingsOf({ ...goal, metric_measure_id: 'habit:t1:streak' }, entries, [])).toEqual([])
  })
})

describe('withMeasureUnits (PR #78 review)', () => {
  const goal = (over: Partial<Goal>) => ({ id: 'g', title: 'Sleep', metric_unit: 'min', metric_measure_id: 'm', deleted_at: null, ...over }) as Goal
  const measure = (over: Partial<Measure>) => ({ id: 'm', kind: 'read', unit: 'min', format: 'number', places: 0, auto_source: '', deleted_at: null, ...over }) as Measure
  it('reads a goal in its measure\'s current unit and format', () => {
    expect(withMeasureUnits([goal({})], [measure({ format: 'duration', unit: '' })])[0].metric_unit).toBe('h:mm')
    expect(withMeasureUnits([goal({})], [measure({ unit: 'kg' })])[0].metric_unit).toBe('kg')
    const same = goal({})
    expect(withMeasureUnits([same], [measure({})])[0]).toBe(same)
    expect(withMeasureUnits([goal({ metric_measure_id: 'habit:x:streak' })], [measure({ unit: 'kg' })])[0].metric_unit).toBe('min')
    expect(withMeasureUnits([goal({})], [measure({ unit: 'kg', deleted_at: 1 })])[0].metric_unit).toBe('min')
    // A goal on activities or a habit keeps its own unit, whatever measure it once read.
    expect(withMeasureUnits([goal({ metric_source: 'activities', metric_unit: 'kcal' })], [measure({ unit: 'kg' })])[0].metric_unit).toBe('kcal')
    expect(withMeasureUnits([goal({ metric_source: 'habit', metric_unit: 'pages' })], [measure({ unit: 'kg' })])[0].metric_unit).toBe('pages')
  })
})
