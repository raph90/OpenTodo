// Stats calculation (OpenSpec change stats, tasks 2.2–2.4): the shared vectors, also run by internal/stats.
import { describe, expect, it } from 'vitest'
import { compositeLevels, breakdown } from "./statComposite"
import { OP_DEFAULTS } from '../generated/opSchema'
import { occurrenceId } from './ids'
import { measuredLevels, measuredSummary, type MeasuredRead, bandOf, dailyPoints, statLevels, statPoints, statSummary, type StatPart } from './statLevel'
import type { Effect, GoalMetricEntry, HabitTally, Task } from './types'
import vectors from './statLevel.vectors.json'

const noon = (date: string) => Date.parse(`${date}T12:00:00Z`)
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)

interface VTask {
  id?: string; title?: string; habit?: boolean; habit_activity?: boolean; habit_step?: number; habit_amount?: number
  recurrence?: string; due?: string; completed?: string; deleted?: boolean; project_id?: string; labels?: string[]
  record_of?: string; date?: string; mark?: string; parent_id?: string
}
interface VEffect { source_kind: string; source_id: string; trigger?: string; amount: number; threshold?: number; cap?: number; deleted?: boolean; stat?: string }

function taskOf(v: VTask): Task {
  if (v.record_of) {
    const done = v.mark !== 'open'
    return {
      ...OP_DEFAULTS.task, id: occurrenceId(v.record_of, v.date!), title: '', series_id: v.record_of, occurrence_date: v.date!,
      due: { date: v.due ?? v.date! }, completed_at: done ? noon(v.date!) : null, project_id: v.project_id ?? null, labels: v.labels ?? [], skipped: v.mark === 'skipped' || v.mark === 'failed',
      failed: v.mark === 'failed', tiny: v.mark === 'tiny', _clock: {},
    } as Task
  }
  return {
    ...OP_DEFAULTS.task, id: v.id!, title: v.title ?? '', habit: !!v.habit, habit_activity: !!v.habit_activity, habit_step: v.habit_step ?? 0,
    habit_amount: v.habit_amount ?? 0, recurrence: v.recurrence ?? null, due: v.due ? { date: v.due } : null,
    completed_at: v.completed ? noon(v.completed) : null, deleted_at: v.deleted ? 1 : null, project_id: v.project_id ?? null,
    labels: v.labels ?? [], parent_id: v.parent_id ?? null,
    skipped: v.mark === 'skipped' || v.mark === 'failed', failed: v.mark === 'failed', tiny: v.mark === 'tiny', _clock: {},
  } as Task
}

function dataOf(v: (typeof vectors.points)[number] & Record<string, unknown>) {
  const tasks = ((v.tasks ?? []) as VTask[]).map(taskOf)
  const tallies = ((v.tallies ?? []) as { series_id: string; date: string; count: number }[]).map((x, i): HabitTally => ({ ...OP_DEFAULTS.habit_tally, id: `t${i}`, device: 'phone', ...x, _clock: {} }) as HabitTally)
  const readings = new Map<string, GoalMetricEntry[]>()
  for (const [i, r] of ((v.readings ?? []) as { measure_id: string; date: string; value: number }[]).entries()) {
    readings.set(r.measure_id, [...(readings.get(r.measure_id) ?? []), { ...OP_DEFAULTS.goal_metric_entry, id: `r${i}`, ...r, created_at: i + 1, _clock: {} } as GoalMetricEntry])
  }
  const effects = ((v.effects ?? []) as VEffect[]).map((e, i): Effect => ({
    ...OP_DEFAULTS.effect, id: `e${i}`, source_kind: e.source_kind, source_id: e.source_id, target_kind: 'stat', target_id: e.stat ?? 's',
    trigger: e.trigger ?? '', amount: e.amount, threshold: e.threshold ?? 0, cap: e.cap ?? null, position: i, created_at: i, deleted_at: e.deleted ? 1 : null, _clock: {},
  }) as Effect)
  return {
    effects,
    data: {
      tasks, tallies, habitOpts: { weekStart: 1 }, readings, dayOf,
      projects: ((v.projects ?? []) as { id: string; parent_id?: string; deleted?: boolean }[]).map((p) => ({ id: p.id, parent_id: p.parent_id ?? null, deleted_at: p.deleted ? 1 : null })),
      labels: ((v.labels ?? []) as { id: string }[]).map((l) => ({ id: l.id, deleted_at: null })),
      measures: ((v.measures ?? []) as { id: string; kind: string }[]).map((m) => ({ ...m, deleted_at: null })),
    },
  }
}

describe('stats vectors', () => {
  for (const v of vectors.levels) {
    it(`levels: ${v.name}`, () => {
      const sets = 'sets' in v && v.sets ? new Map(Object.entries(v.sets as Record<string, number>)) : undefined
      const got = new Map(statLevels({ baseline: v.baseline, lasts: v.lasts }, v.from, v.today, new Map(Object.entries(v.points)), sets).map((l) => [l.date, l.level]))
      for (const [d, want] of Object.entries(v.levels)) expect(got.get(d)).toBeCloseTo(want, 6)
    })
  }
  for (const v of vectors.bands) {
    it(`bands: ${v.name}`, () => {
      const b = (v as { bounds?: number[] }).bounds
      const stat = b ? { band_bad: b[0], band_ok: b[1], band_good: b[2], band_excellent: b[3] } : {}
      expect(bandOf(v.level, stat)).toBe(v.band)
    })
  }
  for (const v of vectors.points) {
    it(`points: ${v.name}`, () => {
      const { effects, data } = dataOf(v as never)
      const days = dailyPoints(statPoints('s', effects, data, v.from, v.today))
      expect(Object.fromEntries(days)).toEqual(Object.fromEntries(Object.entries(v.points).map(([d, n]) => [d, expect.closeTo(n, 9)])))
      const level = (v as { level?: number }).level
      if (level !== undefined) expect(statLevels({ baseline: 50, lasts: 'weeks' }, v.from, v.today, days).at(-1)!.level).toBeCloseTo(level, 9)
    })
  }
  for (const v of vectors.summaries) {
    it(`summary: ${v.name}`, () => {
      const pts = new Map(Object.entries(v.points))
      const levels = statLevels({ baseline: v.baseline, lasts: v.lasts }, v.from, v.today, pts)
      const parts = new Map<string, StatPart[]>([...pts].filter(([d]) => d >= v.from).map(([d, n]) => [d, [{ effectId: 'e', points: n, count: 1 }]]))
      const s = statSummary({ baseline: v.baseline, band_bad: 20, band_ok: 40, band_good: 60, band_excellent: 80 }, levels, parts, v.weeks, v.today)
      expect(s.level).toBeCloseTo(v.level, 9)
      expect(s.band).toBe(v.band)
      expect(s.change).toBeCloseTo(v.change, 9)
      expect(s.drift).toBeCloseTo(v.drift, 9)
      expect(s.moved.map((m) => m.date)).toEqual(v.moved)
      expect(s.spark).toHaveLength(v.spark_days)
    })
  }
})

describe('cost', () => {
  it('two years of daily logs on one effect stays quick: the work is linear in days', () => {
    const from = '2025-01-01'
    const today = '2026-12-31'
    const tallies: HabitTally[] = []
    for (let d = from, i = 0; d <= today; d = new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10), i++) {
      tallies.push({ ...OP_DEFAULTS.habit_tally, id: `t${i}`, series_id: 'pizza', date: d, device: 'phone', count: 1, _clock: {} } as HabitTally)
    }
    const pizza = taskOf({ id: 'pizza', title: 'Pizza', habit: true, habit_activity: true, habit_step: 1 })
    const effect = { ...OP_DEFAULTS.effect, id: 'e', source_kind: 'activity', source_id: 'pizza', target_kind: 'stat', target_id: 's', amount: -0.5, _clock: {} } as Effect
    const start = performance.now()
    const data = { tasks: [pizza], tallies, readings: new Map(), dayOf, projects: [], labels: [], measures: [] }
    const levels = statLevels({ baseline: 50, lasts: 'weeks' }, from, today, dailyPoints(statPoints('s', [effect], data, from, today)))
    expect(levels).toHaveLength(730)
    expect(levels.at(-1)!.level).toBeLessThan(50)
    expect(performance.now() - start).toBeLessThan(1000)
  })
})

describe('measured stats', () => {
  it.each(vectors.measured)('$name', (v) => {
    const stat = { ...OP_DEFAULTS.stat, ...v, band_bad: 25, band_ok: 50, band_good: 75, band_excellent: 100 }
    const days = measuredLevels(stat, v.read as MeasuredRead, new Map(Object.entries(v.values)) as Map<string, number>, new Map(v.holds.map((d) => [d, ['gym']])), v.today)
    const s = measuredSummary(stat, days, 4, v.today)
    if (v.level == null) return expect(s).toMatchObject({ level: null, band: null, spark: [] })
    expect(s.level).toBeCloseTo(v.level)
    expect(s.value).toBeCloseTo(v.value!)
    expect(s.drift).toBeCloseTo(v.drift)
    expect(days.at(-1)?.event ?? '').toBe(v.event)
    if (v.read === 'estimate') expect(s.testedOn).toBe(Object.keys(v.values).at(-1))
  })
})

describe('composite levels and rounded change', () => {
  it.each(vectors.composite)('$name', ({ levels, weights, level }) => {
    const days = compositeLevels(levels.map((x, i) => ({ weight: weights[i], levels: x == null ? [] : [{ date: '2026-01-01', level: x }] })))
    expect(days[0]?.level ?? null).toBe(level)
  })
  it.each(vectors.breakdown)('$name', ({ points, change, drift, other }) => {
    const parts = points.map((n, i) => ({ source: String(i), kind: 'habit', stat: 'A', count: 1, points: n }))
    expect(breakdown(change, parts, drift).other).toBe(other)
  })
})
