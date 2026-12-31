// Habit numbers (OpenSpec change measures, D5).
import { describe, expect, it } from 'vitest'
import { addDaysISO } from './dateParts'
import { evaluateGoal, type GoalEvalContext } from './goals'
import { habitNumberSeries, habitRef, numbersOf, parseHabitRef } from './habitNumbers'
import { habitStats } from './habits'
import { occurrenceId } from './ids'
import { goalEntries } from './measures'
import vectors from './measures.vectors.json'
import type { Goal, Task } from './types'

const task = (over: Partial<Task>): Task => ({
  id: 'x', title: 'T', description: '', project_id: null, parent_id: null, priority: 4, due: null, labels: [], position: 0,
  created_at: 1, completed_at: null, deleted_at: null, estimate_minutes: null, recurrence: null, series_id: null,
  assignee_id: null, section_id: null, ical_extra: null, _clock: {}, ...over,
} as Task)

const TODAY = '2026-12-15'
const series = task({ id: 'h', title: 'Call mum', habit: true, recurrence: 'every day', due: { date: TODAY } })
const rec = (date: string, extra: Partial<Task> = {}) => task({ id: occurrenceId('h', date), series_id: 'h', due: { date }, completed_at: 100, ...extra })

function year(missing: readonly string[] = []): Task[] {
  const rows = [series]
  for (let d = '2025-12-15'; d < TODAY; d = addDaysISO(d, 1)) if (!missing.includes(d)) rows.push(rec(d))
  return rows
}

describe('habit references', () => {
  it('reads and writes habit:<task>:<number>[:<weeks>]', () => {
    expect(parseHabitRef('habit:h:streak')).toEqual({ seriesId: 'h', number: 'streak', weeks: 4 })
    expect(parseHabitRef('habit:h:rate:12')).toEqual({ seriesId: 'h', number: 'rate', weeks: 12 })
    expect(parseHabitRef('m-1')).toBeNull()
    expect(habitRef('h', 'amount', 1)).toBe('habit:h:amount:1')
    expect(numbersOf(series)).toEqual(['streak', 'strength', 'rate'])
  })
})

describe('a habit number\'s history', () => {
  it('starts readings on the logical day of the piece owning the history date', () => {
    const root = { ...series, habit_start_date: '2026-10-16', due: { date: '2026-10-13', time: '09:00', tz: 'UTC' } }
    const next = { ...series, id: 'next', split_from: { series: root.id, date: '2026-10-14' },
      due: { date: '2026-10-18', time: '01:00', tz: 'UTC' } }
    const readings = habitNumberSeries({ seriesId: next.id, number: 'strength', weeks: 1 }, [root, next],
      '2026-10-17', { zone: 'UTC', dayStart: 240 })
    expect(readings[0]?.date).toBe('2026-10-15')
  })

  it('preserves the stored cutoff and projected due date for early morning readings', () => {
    const due = (date: string) => ({ date, time: '01:00', tz: 'UTC' })
    const h = { ...series, due: due('2026-10-16') }
    const logs = ['2026-10-12', '2026-10-13'].map((date) => rec(date, { due: due(date) }))
    const opts = { zone: 'UTC', dayStart: 240 }
    for (const number of ['streak', 'strength'] as const) {
      const ref = { seriesId: h.id, number, weeks: 1 }
      const original = habitNumberSeries(ref, [h, ...logs], '2026-10-15', opts)
      const extended = habitNumberSeries(ref, [{ ...h, habit_start_date: '2026-10-12' }, ...logs], '2026-10-15', opts)
      expect(extended.filter((r) => r.date && r.date >= '2026-10-12')).toEqual(original)
      if (number === 'streak') expect(extended.find((r) => r.date === '2026-10-13')?.value).toBe(2)
    }
  })

  it.each(['target', 'avoid'])('respects the stored cutoff for early morning %s records', (mode) => {
    const due = (date: string) => ({ date, time: '01:00', tz: 'UTC' })
    const settings = mode === 'target' ? { habit_target: 2, habit_period: 'week' } : { habit_mode: 'avoid' }
    const h = { ...series, ...settings, due: due('2026-10-21') }
    const logs = ['2026-10-13', '2026-10-15', '2026-10-19'].map((date) =>
      rec(date, { due: due(date), slipped: mode === 'avoid' && date !== '2026-10-13' }))
    const opts = { zone: 'UTC', dayStart: 240 }
    for (const number of ['streak', 'strength'] as const) {
      const ref = { seriesId: h.id, number, weeks: 1 }
      const original = habitNumberSeries(ref, [h, ...logs], '2026-10-20', opts)
      const extended = habitNumberSeries(ref, [{ ...h, habit_start_date: '2026-10-13' }, ...logs], '2026-10-20', opts)
      expect(extended.slice(1)).toEqual(original)
    }
  })

  it('preserves historical strength before a rule ends when the start is made explicit', () => {
    const h = { ...series, recurrence: 'every day until 2026-03-31' }
    const logs = Array.from({ length: 31 }, (_, i) => rec(addDaysISO('2026-03-01', i)))
    const ref = { seriesId: h.id, number: 'strength', weeks: 1 } as const
    const original = habitNumberSeries(ref, [h, ...logs], TODAY)
    const explicit = habitNumberSeries(ref, [{ ...h, habit_start_date: '2026-03-01' }, ...logs], TODAY)
    expect(explicit[14]).toMatchObject({ date: '2026-03-15', value: 55 })
    expect(explicit).toEqual(original)
  })

  it('keeps daily progress through skips, slips and target boundaries when history is extended', () => {
    const dates = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-14']
    for (const settings of [{}, { habit_mode: 'avoid' }, { habit_target: 2, habit_period: 'week' }]) {
      const h = { ...series, ...settings, habit_start_date: dates[0] }
      const rows = [h, rec(dates[0]), rec(dates[1], { skipped: true }), rec(dates[2], { slipped: h.habit_mode === 'avoid' }), rec(dates[3])]
      for (const number of ['strength', 'streak'] as const) {
        const ref = { seriesId: 'h', number, weeks: 1 }
        const expected = habitNumberSeries(ref, [{ ...h, habit_start_date: null }, ...rows.slice(1)], TODAY)
        expect(habitNumberSeries(ref, rows, TODAY)).toEqual(expected)
        expect(habitNumberSeries(ref, rows, TODAY, {}, dates[3])).toEqual(expected.slice(-2))
      }
    }
  })

  it('keeps the full explicit streak series without rereading the schedule for each date', () => {
    let reads = 0
    const row = { ...series, habit_start_date: '2024-01-01', get recurrence() { reads++; return 'every day' } }
    const readings = habitNumberSeries({ seriesId: 'h', number: 'streak', weeks: 1 }, [row], TODAY)
    expect(readings[0]).toMatchObject({ date: '2024-01-01', value: 0 })
    expect(readings.at(-1)).toMatchObject({ date: TODAY, value: 0 })
    expect(reads).toBeLessThan(50)
  })

  it('reports a zero rate for an explicit missed day before any check-ins', () => {
    const rows = [{ ...series, habit_start_date: '2026-12-14' }]
    expect(habitNumberSeries({ seriesId: 'h', number: 'rate', weeks: 1 }, rows, TODAY).at(-1)?.value).toBe(0)
  })

  it('keeps backfilled numeric readings after clearing the start beyond 50 pieces', () => {
    const date = '2026-01-01'
    const root = { ...series, habit_start_date: date as string | null }
    const rows: Task[] = [root]
    for (let i = 1; i <= 50; i++) {
      const day = addDaysISO(date, i)
      rows.push({ ...series, id: `part-${i}`, due: { date: day }, split_from: { series: rows.at(-1)!.id, date: day } })
    }
    const last = rows.at(-1)!
    rows.push(rec(date, { habit_value: 7 }))
    const tallies = [{ id: 't', series_id: root.id, date, device: 'phone', count: 2, created_at: 1, deleted_at: null, _clock: {} }]
    root.habit_start_date = null
    for (const [number, value] of [['amount', 2], ['value', 7]] as const) {
      last.habit_amount = number === 'amount' ? 2 : 0
      last.habit_measure = number === 'value'
      const readings = habitNumberSeries({ seriesId: last.id, number, weeks: 1 }, rows, '2026-02-20', { tallies })
      expect(readings[0]).toMatchObject({ date, value })
    }
  })

  it('has the whole year of a streak, ending at what the habit page shows', () => {
    const rows = year()
    const s = habitNumberSeries({ seriesId: 'h', number: 'streak', weeks: 4 }, rows, TODAY)
    expect(s[0]).toMatchObject({ date: '2025-12-15', value: 1 })
    expect(s.find((r) => r.date === '2026-06-01')?.value).toBe(169)
    expect(s.at(-1)).toMatchObject({ date: TODAY, value: habitStats(series, rows, TODAY)!.current })
    expect(s.at(-1)!.value).toBe(365)
  })

  it('breaks a streak on a missed day and takes the kept rate over its weeks', () => {
    const rows = year(['2026-12-10'])
    const streak = habitNumberSeries({ seriesId: 'h', number: 'streak', weeks: 4 }, rows, TODAY)
    expect(streak.find((r) => r.date === '2026-12-09')?.value).toBeGreaterThan(300)
    expect(streak.find((r) => r.date === '2026-12-10')?.value).toBe(0)
    expect(streak.at(-1)?.value).toBe(4)
    const rate = habitNumberSeries({ seriesId: 'h', number: 'rate', weeks: 1 }, rows, TODAY)
    // 2026-12-09 to 12-15: six of six due days kept before today, one missed: 5/6.
    expect(rate.at(-1)?.value).toBeCloseTo(83.3, 1)
  })

  it('counts a past window\'s missed last day in its kept rate', () => {
    // Kept 12-02 to 12-07, missed 12-08: the week ending 12-08 kept 6 of 7.
    const rows = [series, ...['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'].map((d) => rec(d))]
    const rate = habitNumberSeries({ seriesId: 'h', number: 'rate', weeks: 1 }, rows, TODAY)
    expect(rate.find((r) => r.date === '2026-12-08')?.value).toBeCloseTo(85.7, 1)
  })

  it('starts on a day logged short of its amount, which has a tally and no record', () => {
    const read = task({ id: 'r', title: 'Read', habit: true, recurrence: 'every day', due: { date: TODAY }, habit_amount: 30, habit_unit: 'min' } as Partial<Task>)
    const tallies = [{ id: 't1', series_id: 'r', date: '2026-12-13', device: 'd', count: 10, created_at: 1, deleted_at: null, _clock: {} }]
    const s = habitNumberSeries({ seriesId: 'r', number: 'amount', weeks: 1 }, [read], TODAY, { tallies } as never)
    expect(s[0]).toMatchObject({ date: '2026-12-13', value: 10 })
    expect(s.at(-1)?.value).toBe(10)
  })

  it('gives a goal on Call mum › strength the strength its page shows', () => {
    const rows = year(['2026-12-01', '2026-12-05'])
    const goal = {
      id: 'g', title: 'Strong', start_date: '2026-12-01', target_date: null, parent_id: null, counts_towards_parent: false,
      success_percent: null, pinned_to_today: false, color: '', icon: null, metric_kind: 'latest', metric_start: 0, metric_target: 100,
      metric_unit: '', metric_direction: '', metric_window_weeks: 0, metric_source: '', metric_habit_id: null, metric_group: '',
      metric_combine: '', metric_fill: null, metric_measure_id: 'habit:h:strength', description: '', notes_doc: '', done_at: 0,
      position: 0, created_at: 0, deleted_at: null, _clock: {},
    } as Goal
    const entries = goalEntries([goal], [], [], { tasks: rows, today: TODAY })
    const ctx: GoalEvalContext = { goals: [goal], links: [], entries, tasks: rows, projects: [], labels: [] }
    const strength = habitStats(series, rows, TODAY)!.strength
    const metric = evaluateGoal(goal, ctx, 'whole', TODAY).items.find((i) => i.kind === 'metric')
    expect(metric?.detail).toBe(`${strength} → 100`)
  })
})

describe('habit number vectors (measures.vectors.json)', () => {
  for (const v of [vectors.habitNumbers, vectors.habitNumbersWeekly]) {
    const rows: Task[] = [task({ id: 'series-1', habit: true, recurrence: v.rule, due: { date: v.due } })]
    const marks: Record<string, string> = {}
    for (let d = v.doneFrom; d && d <= v.doneTo; d = addDaysISO(d, 1)) marks[d] = 'done'
    Object.assign(marks, v.records)
    for (const [date, st] of Object.entries(marks)) {
      if (st === 'none') continue
      rows.push(task({ id: occurrenceId('series-1', date), series_id: 'series-1', due: { date }, completed_at: 100, skipped: st === 'skipped' || st === 'failed', failed: st === 'failed', tiny: st === 'tiny' }))
    }
    for (const c of v.cases) {
      it(c.name, () => {
        const s = habitNumberSeries(parseHabitRef(c.ref)!, rows, v.today)
        expect(s.find((r) => r.date === c.date)?.value ?? null).toBe(c.expect)
      })
    }
  }
})

describe('a measured habit\'s value (PR #78 review)', () => {
  it('carries the last value before the window in, so a short window keeps the current value', () => {
    const weigh = task({ id: 'w', title: 'Weigh', habit: true, habit_measure: true, recurrence: 'every day', due: { date: TODAY } } as Partial<Task>)
    const at = (date: string, v: number) => task({ id: occurrenceId('w', date), series_id: 'w', due: { date }, completed_at: 100, habit_value: v } as Partial<Task>)
    const s = habitNumberSeries({ seriesId: 'w', number: 'value', weeks: 4 }, [weigh, at('2026-11-20', 84), at('2026-12-01', 82.5)], TODAY, {}, '2026-12-08')
    expect(s.map((r) => [r.date, r.value])).toEqual([['2026-12-01', 82.5]])
  })
})
