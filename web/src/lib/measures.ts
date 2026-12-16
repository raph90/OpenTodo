// Measures (OpenSpec change measures): numbers the owner tracks, read by goals
// and later stats. A measure's readings are goal_metric_entry rows carrying its
// id (D1); its value is computed from them, never stored (D2). Pure: the Go twin
// in internal/measures runs the same measures.vectors.json.
import { parseDuration, formatMinutes } from './duration'
import { habitNumberSeries, parseHabitRef } from './habitNumbers'
import { DURATION_UNIT } from './goals'
import type { HabitOptions } from './habits'
import type { Goal, GoalMetricEntry, Measure, Task } from './types'


/** A goal's metric_measure_id that names a habit number, not a measure (D5). */
export function isHabitNumber(ref: string | null | undefined): boolean {
  return !!ref && ref.startsWith('habit:')
}

export function statIdOf(ref: string | null | undefined): string | undefined {
  return ref?.startsWith('stat:') ? ref.slice(5) : undefined
}

const byTime = (a: GoalMetricEntry, b: GoalMetricEntry) =>
  (a.date ?? '').localeCompare(b.date ?? '') || a.created_at - b.created_at

/**
 * A goal's measure's readings, with the goal's entries not yet tagged with a
 * measure: logged by a client from before measures, or before this device's
 * upgrade reached them. The next upgrade tags them (measureUpgrade).
 */
function readingsWithStrays(measureId: string, goalId: string, entries: readonly GoalMetricEntry[]): GoalMetricEntry[] {
  return entries
    .filter((e) => (e.measure_id === measureId || (!e.measure_id && e.goal_id === goalId)) && !e.deleted_at && e.date)
    .sort(byTime)
}

/**
 * A measure's value on a day from its readings (oldest first): the latest reading
 * for a read or automatic measure; for a counted one the latest `set` (or 0) plus
 * every amount after it. Null when nothing is recorded by then.
 */
export function measureValueAt(kind: string, readings: readonly GoalMetricEntry[], date?: string): number | null {
  let value: number | null = null
  for (const r of readings) {
    if (date && (r.date ?? '') > date) break
    if (kind === 'counted') value = r.mode === 'set' ? r.value : (value ?? 0) + r.value
    else value = r.value
  }
  return value
}

/** Readings with each value replaced by the measure's value after it: a counted measure read as a level. */
export function runningValues(kind: string, readings: readonly GoalMetricEntry[]): GoalMetricEntry[] {
  if (kind !== 'counted') return [...readings]
  let value = 0
  return readings.map((r) => {
    value = r.mode === 'set' ? r.value : value + r.value
    return { ...r, value }
  })
}

/**
 * The entries a goal reads (D1, D3). A goal on a measure reads its readings: as
 * amounts for a total goal, as the running value for any other goal on a counted
 * measure. A deleted measure hides them. A goal not yet upgraded, or whose measure
 * has not arrived yet, reads its own entries. A habit number has no entries here.
 */
export function readingsOf(
  goal: Pick<Goal, 'id' | 'metric_kind' | 'metric_measure_id'>,
  entries: readonly GoalMetricEntry[],
  measures: readonly Measure[],
): GoalMetricEntry[] {
  const ref = goal.metric_measure_id
  if (isHabitNumber(ref) || statIdOf(ref)) return []
  const measure = ref ? measures.find((m) => m.id === ref) : undefined
  if (!measure) return entries.filter((e) => e.goal_id === goal.id && !e.deleted_at && e.date).sort(byTime)
  if (measure.deleted_at) return []
  const live = readingsWithStrays(measure.id, goal.id, entries)
  return goal.metric_kind === 'total' ? live : runningValues(measure.kind, live)
}

/**
 * Every goal's readings as the goal scorers read them (D1): each goal's
 * readingsOf, labelled with that goal's id, so two goals on one measure both see
 * its readings and the scorers keep selecting by goal_id.
 */
export function goalEntries(
  goals: readonly Goal[],
  entries: readonly GoalMetricEntry[],
  measures: readonly Measure[],
  habits?: {
    tasks: readonly Task[]
    today: string
    opts?: HabitOptions
    statLevels?: ReadonlyMap<string, readonly { date: string; level: number }[]>
  },
): GoalMetricEntry[] {
  const out: GoalMetricEntry[] = []
  for (const g of goals) {
    if (g.deleted_at) continue
    // Stat levels are evidence, never stored entries. A milestone keeps its best
    // value, so bound the evidence before handing it to the scorer and chart.
    const statId = statIdOf(g.metric_measure_id)
    if (statId) {
      if (!habits || !['average', 'milestone', 'latest'].includes(g.metric_kind)) continue
      for (const { date, level } of habits.statLevels?.get(statId) ?? []) {
        if (date > habits.today || (g.start_date && date < g.start_date) || (g.target_date && date > g.target_date)) continue
        out.push({
          id: `stat:${statId}:${date}`, goal_id: g.id, date, value: level, note: '', measure_id: null,
          mode: '', position: 0, created_at: 0, deleted_at: null, _clock: {},
        })
      }
      continue
    }
    // A habit number's readings are computed from the habit, with its full history (D5).
    const ref = habits ? parseHabitRef(g.metric_measure_id) : null
    const readings = ref && habits ? habitNumberSeries(ref, habits.tasks, habits.today, habits.opts) : readingsOf(g, entries, measures)
    for (const e of readings) out.push(e.goal_id === g.id ? e : { ...e, goal_id: g.id })
  }
  return out
}

/** A goal's readings as recorded (amounts, not running values), newest first: its history to correct. */
export function goalHistory(goal: Pick<Goal, 'id' | 'metric_measure_id'>, entries: readonly GoalMetricEntry[], measures: readonly Measure[]): GoalMetricEntry[] {
  const ref = goal.metric_measure_id
  if (isHabitNumber(ref) || statIdOf(ref)) return []
  const measure = ref ? measures.find((m) => m.id === ref) : undefined
  if (measure?.deleted_at) return []
  const live = measure ? readingsWithStrays(measure.id, goal.id, entries) : entries.filter((e) => e.goal_id === goal.id && !e.deleted_at && e.date).sort(byTime)
  return live.reverse()
}

// ---- units and formats (spec: Units and formats) ----

const CURRENCY = /^(?:[A-Z]{0,3}[$£€¥₹₩₽₺₪₫฿₴₦₱₲₵₡]|[A-Z]{0,2}\$)$/

/** A unit written before the number: a currency symbol (£, $, €, A$…). */
export function unitLeads(unit: string): boolean {
  return CURRENCY.test(unit.trim())
}

const formats = new Map<string, Intl.NumberFormat>()
function numberFormat(locale: string, places: number): Intl.NumberFormat {
  const key = `${locale}|${places}`
  let f = formats.get(key)
  if (!f) {
    f = new Intl.NumberFormat(locale, { minimumFractionDigits: places, maximumFractionDigits: places })
    formats.set(key, f)
  }
  return f
}

function decimalSeparator(locale: string): string {
  return numberFormat(locale, 1).formatToParts(1.5).find((p) => p.type === 'decimal')?.value ?? '.'
}

const clampPlaces = (n: number) => Math.min(3, Math.max(0, Math.round(Number.isFinite(n) ? n : 1)))

/** A value as the measure shows it: 81.7 kg, £3,170.50, 7h 20m, 40%. */
export function formatMeasure(m: Pick<Measure, 'unit' | 'format' | 'places'>, value: number, locale = 'en'): string {
  if (m.format === 'duration') return (value < 0 ? '−' : '') + formatMinutes(Math.abs(value))
  if (m.format === 'percent') return `${numberFormat(locale, 0).format(value)}%`
  const unit = m.unit.trim()
  const n = numberFormat(locale, clampPlaces(m.places)).format(Math.abs(value))
  const sign = value < 0 ? '−' : ''
  if (!unit) return sign + n
  return unitLeads(unit) ? `${sign}${unit}${n}` : `${sign}${n} ${unit}`
}

/** A typed value in the measure's terms, or null when it cannot be read. Durations come back in minutes. */
export function parseMeasure(m: Pick<Measure, 'unit' | 'format'>, text: string, locale = 'en'): number | null {
  let s = text.trim()
  if (!s) return null
  let negative = false
  if (/^[-−]/.test(s)) { negative = true; s = s.slice(1).trim() }
  let n: number | null
  if (m.format === 'duration') {
    n = parseDuration(s)
    if (n === null && /^\d+(?:\.\d+)?$/.test(s)) n = Number(s)
  } else {
    if (m.format === 'percent') s = s.replace(/%$/, '').trim()
    const unit = m.unit.trim()
    if (unit && s.toLowerCase().startsWith(unit.toLowerCase())) s = s.slice(unit.length).trim()
    if (unit && s.toLowerCase().endsWith(unit.toLowerCase())) s = s.slice(0, -unit.length).trim()
    n = parseDecimal(s, decimalSeparator(locale))
  }
  if (n === null || !Number.isFinite(n)) return null
  return negative ? -n : n
}

function parseDecimal(s: string, decimal: string): number | null {
  let t = s.replace(/[\s  ']/g, '')
  if (decimal === ',') {
    // 1.234,5 or 81,6; a lone point with no comma is a decimal point too (81.6).
    t = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t
  } else {
    t = t.replace(/,/g, '')
  }
  return /^\d+(?:\.\d+)?$|^\.\d+$/.test(t) ? Number(t) : null
}

// ---- the Measures tab and a measure's page (D6) ----

/**
 * A measure's readings as recorded, oldest first: its own, and the entries of
 * goals reading it that are not yet tagged with it (D3).
 */
export function measureReadings(measureId: string, goals: readonly Pick<Goal, 'id' | 'metric_measure_id' | 'deleted_at'>[], entries: readonly GoalMetricEntry[]): GoalMetricEntry[] {
  const goalIds = new Set(goals.filter((g) => g.metric_measure_id === measureId).map((g) => g.id))
  return entries
    .filter((e) => (e.measure_id === measureId || (!e.measure_id && goalIds.has(e.goal_id))) && !e.deleted_at && e.date)
    .sort(byTime)
}

export interface MeasureChange {
  /** The change in the measure's unit over the period, null with nothing to compare. */
  delta: number | null
  /** The change is in the measure's better direction. */
  better: boolean
}

/** A measure's change over `weeks` up to `today`: its value now less its value then (D6). */
export function measureChange(m: Pick<Measure, 'kind' | 'direction'>, readings: readonly GoalMetricEntry[], today: string, weeks: number, addDays: (d: string, n: number) => string): MeasureChange {
  const now = measureValueAt(m.kind, readings, today)
  const then = measureValueAt(m.kind, readings, addDays(today, -7 * weeks))
  if (now === null || then === null) return { delta: null, better: false }
  const delta = now - then
  return { delta, better: m.direction === 'down' ? delta < 0 : delta > 0 }
}

/** The measure's value at the period's start and after each reading in it, for its sparkline (the chart's line shape). */
export function measureSpark(kind: string, readings: readonly GoalMetricEntry[], today: string, weeks: number, addDays: (d: string, n: number) => string): number[] {
  const from = addDays(today, -7 * weeks)
  const start = measureValueAt(kind, readings, from)
  const out = start === null ? [] : [start]
  let value = start
  for (const r of readings) {
    const d = r.date ?? ''
    if (d <= from || d > today) continue
    value = kind === 'counted' ? (r.mode === 'set' ? r.value : (value ?? 0) + r.value) : r.value
    out.push(value)
  }
  return out
}

// ---- automatic measures (D4): the sources the server's daily job counts ----

export const AUTO_SOURCES = ['inbox', 'overdue', 'open', 'done7', 'share7', 'minutes7', 'since'] as const
/** Sources counted in a scope: Inbox has none, and since counts a habit. */
export const SCOPED_SOURCES: readonly string[] = ['overdue', 'open', 'done7', 'share7', 'minutes7']

/** How a measure's values show: an automatic one in its source's format, without a unit but for counts (D4). */
export function shownAs(m: Pick<Measure, 'kind' | 'unit' | 'format' | 'places' | 'auto_source'>): Pick<Measure, 'unit' | 'format' | 'places'> {
  if (m.kind !== 'automatic') return { unit: m.unit, format: m.format || 'number', places: m.places ?? 1 }
  if (m.auto_source === 'share7') return { unit: '', format: 'percent', places: 0 }
  if (m.auto_source === 'minutes7') return { unit: '', format: 'duration', places: 0 }
  return { unit: m.auto_source === 'since' ? 'days' : m.unit, format: 'number', places: 0 }
}

/**
 * Goals as they read: a goal on a measure shows the measure's current unit and
 * format (PR #78 review), so changing the measure changes its goals at once.
 */
export function withMeasureUnits(goals: readonly Goal[], measures: readonly Measure[]): Goal[] {
  const byId = new Map(measures.filter((m) => !m.deleted_at).map((m) => [m.id, m]))
  return goals.map((g) => {
    // Only while the goal reads the measure: a source of activities or a habit has its own unit.
    const reads = g.metric_source !== 'activities' && g.metric_source !== 'habit'
    const m = reads && g.metric_measure_id ? byId.get(g.metric_measure_id) : undefined
    if (!m) return g
    const as = shownAs(m)
    const unit = as.format === 'duration' ? DURATION_UNIT : as.unit
    return unit === g.metric_unit ? g : { ...g, metric_unit: unit }
  })
}
