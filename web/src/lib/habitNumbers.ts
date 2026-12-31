// Habit numbers (OpenSpec change measures, D5): a habit's streak, strength,
// kept rate, amount and value, read like a measure. Computed from the habit's
// rows on each read and never stored. A day's number is the habit as it stood
// at the end of that day; today's is exactly what the habit's page shows.
import { addDaysISO } from './dateParts'
import { habitValues } from './goalAverage'
import { eachHabitProgress, habitGoal, habitRowsOf, habitRule, habitStats, habitViewDate, measureUnit, pieceFor, scheduled, type HabitOptions } from './habits'
import { lineageOf } from './lineage'
import { isRecordOf, recordDate } from './recurring'
import { keptRate } from './trends'
import type { GoalMetricEntry, HabitTally, Measure, Task } from './types'

export type HabitNumber = 'streak' | 'strength' | 'rate' | 'amount' | 'value'
export const HABIT_NUMBER_WEEKS = [1, 4, 12] as const

export interface HabitRef {
  seriesId: string
  number: HabitNumber
  /** The weeks a rate or amount is taken over. */
  weeks: number
}

const NUMBERS: ReadonlySet<string> = new Set(['streak', 'strength', 'rate', 'amount', 'value'])

/** `habit:<task>:<number>[:<weeks>]` read, or null when it is not one. */
export function parseHabitRef(ref: string | null | undefined): HabitRef | null {
  const m = /^habit:([^:]+):([a-z]+)(?::(\d+))?$/.exec(ref ?? '')
  if (!m || !NUMBERS.has(m[2])) return null
  const weeks = m[3] ? Number(m[3]) : 4
  return { seriesId: m[1], number: m[2] as HabitNumber, weeks: (HABIT_NUMBER_WEEKS as readonly number[]).includes(weeks) ? weeks : 4 }
}

export function habitRef(seriesId: string, number: HabitNumber, weeks?: number): string {
  return number === 'rate' || number === 'amount' ? `habit:${seriesId}:${number}:${weeks ?? 4}` : `habit:${seriesId}:${number}`
}

/** The numbers a habit offers: an amount for an amount habit, a value for a measured one. */
export function numbersOf(series: Task): HabitNumber[] {
  const out: HabitNumber[] = ['streak', 'strength', 'rate']
  if (measureUnit(series) !== null) out.push('value')
  else if (habitGoal(series) > 0) out.push('amount')
  return out
}

/** How a habit number shows: as a measure with the habit's unit (spec: Habit numbers). */
export function habitNumberMeasure(series: Task, ref: HabitRef): Pick<Measure, 'unit' | 'format' | 'places' | 'direction' | 'kind'> {
  const base = { direction: 'up', kind: 'read' }
  switch (ref.number) {
    case 'streak': return { ...base, unit: 'days', format: 'number', places: 0 }
    case 'strength': return { ...base, unit: '', format: 'number', places: 0 }
    case 'rate': return { ...base, unit: '', format: 'percent', places: 0 }
    default: return { ...base, unit: series.habit_unit ?? '', format: 'number', places: 1 }
  }
}

/** The first day on or after `from` the habit's rule schedules, anchored at its real due date. */
function occurrenceFrom(series: Task, from: string): string {
  const rule = habitRule(series)
  if (!rule) return from
  for (let i = 0; i < 400; i++) {
    const d = addDaysISO(from, i)
    if (scheduled(rule, series.due?.date ?? null, d)) return d
  }
  return from
}

/** The rows and tallies of a habit as they stood at the end of `date`. */
function asOf(series: Task, ids: readonly string[], rows: readonly Task[], tallies: readonly HabitTally[], date: string): { series: Task; rows: Task[]; tallies: HabitTally[] } {
  // Records after that day, of any piece of the habit's lineage, had not happened yet.
  const kept = rows.filter((t) => !(ids.some((id) => isRecordOf(id, t)) && (recordDate(t) ?? '') > date))
  const next = addDaysISO(date, 1)
  // The current occurrence then was after that day: the real one if earlier, else the
  // first day the rule schedules from the next day on, in the rule's phase (an
  // `every week` habit anchored on Monday stays on Mondays).
  const due = series.due?.date && series.due.date < next ? series.due : { ...(series.due ?? { date: next }), date: occurrenceFrom(series, next) }
  return { series: { ...series, due } as Task, rows: kept, tallies: tallies.filter((x) => (x.date ?? '') <= date) }
}

function numberOn(series: Task, rows: readonly Task[], ref: HabitRef, date: string, today: string, opts: HabitOptions): number | null {
  switch (ref.number) {
    case 'streak':
    case 'strength': {
      const s = habitStats(series, rows, today, opts)
      if (!s) return null
      return ref.number === 'streak' ? s.current : s.strength
    }
    case 'rate': {
      const r = keptRate(series, rows, addDaysISO(date, 1 - ref.weeks * 7), date, today, opts)
      return r === null ? null : Math.round(r * 1000) / 10
    }
    case 'amount': {
      const src = habitValues(series, rows, date, date, today, opts)
      const from = addDaysISO(date, 1 - ref.weeks * 7)
      let sum = 0
      for (const [d, vs] of src.values) if (d >= from && d <= date) for (const v of vs) sum += v
      return sum
    }
    case 'value': {
      const src = habitValues(series, rows, date, date, today, opts)
      const v = src.values.get(date)
      return v && v.length ? v[v.length - 1] : null
    }
  }
}

/**
 * The first day a habit has anything logged: where its history starts. Records of
 * every piece of its lineage count (a resumed habit keeps its past), and so do
 * live tallies (a day logged short of its amount has no record).
 */
function firstDay(ids: readonly string[], rows: readonly Task[], tallies: readonly HabitTally[]): string | null {
  let first: string | null = null
  const see = (d: string | null | undefined) => { if (d && (!first || d < first)) first = d }
  for (const t of rows) if (!t.deleted_at && ids.some((id) => isRecordOf(id, t))) see(recordDate(t))
  for (const x of tallies) if (!x.deleted_at && x.count > 0 && ids.includes(x.series_id)) see(x.date)
  return first
}

/**
 * A habit number's history as readings, one a day from the habit's first record
 * (or `from`, if later) to `today`; a measured habit's value only on days with one.
 */
export function habitNumberSeries(
  ref: HabitRef,
  tasks: readonly Task[],
  today: string,
  opts: HabitOptions = {},
  from?: string,
): GoalMetricEntry[] {
  const series = tasks.find((t) => t.id === ref.seriesId && !t.deleted_at)
  if (!series) return []
  const rows = habitRowsOf(tasks)(series)
  const all = [series, ...rows.filter((r) => r.id !== series.id)]
  const tallies = [...(opts.tallies ?? [])]
  const pieces = lineageOf(series, tasks, true)
  const ids = pieces.map((p) => p.task.id)
  const date = pieces[0].task.habit_start_date
  const history = date && ref.number !== 'value' && ref.number !== 'amount'
    ? habitViewDate(pieceFor(series, rows, date), date, opts) : null
  const first = [firstDay(ids, rows, tallies), history].filter((d): d is string => !!d).sort()[0]
  const start = [first, from].filter((d): d is string => !!d).sort().pop()
  if (!start || start > today) return []
  const out: GoalMetricEntry[] = []
  const refText = habitRef(ref.seriesId, ref.number, ref.weeks)
  const reading = (d: string, value: number): GoalMetricEntry => ({
    id: `${refText}:${d}`, goal_id: '', date: d, value, note: '', measure_id: refText, mode: '',
    position: 0, created_at: 0, deleted_at: null, _clock: {},
  })
  // A measured value is sparse: the last one before the window is still the current
  // value, so it comes along (PR #78 review); the chart draws only its window.
  if (ref.number === 'value' && from && start === from) {
    const days = [...new Set(all.filter((t) => !t.deleted_at && ids.some((id) => isRecordOf(id, t))).map((t) => recordDate(t) ?? '').filter((d) => d && d < from))].sort().reverse()
    for (const d of days) {
      const a = asOf(series, ids, all, tallies, d)
      const v = numberOn(a.series, a.rows, ref, d, d, { ...opts, tallies: a.tallies })
      if (v !== null) { out.push(reading(d, v)); break }
    }
  }
  const progress = history && (ref.number === 'streak' || ref.number === 'strength')
  if (progress) eachHabitProgress(series, all, { ...opts, tallies }, start, today, ref.number === 'strength', (date, streak, strength) => {
    out.push(reading(date, ref.number === 'streak' ? streak : strength))
  })
  for (let d = progress ? today : start; d <= today; d = addDaysISO(d, 1)) {
    const value = d === today
      ? numberOn(series, all, ref, d, today, opts)
      : (() => {
        const a = asOf(series, ids, all, tallies, d)
        // A past day is over: a rate counts its last day as missed if it was, as
        // a clock on the next day sees it; only the real today is still open.
        return numberOn(a.series, a.rows, ref, d, ref.number === 'rate' ? addDaysISO(d, 1) : d, { ...opts, tallies: a.tallies })
      })()
    if (value === null) continue
    out.push(reading(d, value))
  }
  return out
}
