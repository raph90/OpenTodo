// Stats (OpenSpec change stats, D3): a stat's daily points from what the owner
// did, and its level from those points. Pure and computed, never stored; the Go
// twin is internal/stats, and both run web/src/lib/statLevel.vectors.json.
import { dayTotals, isOpenActivity, servingOf } from './activities'
import { addDaysISO } from './dateParts'
import { habitDays, habitGoal, type HabitOptions } from './habits'
import { measureValueAt, runningValues } from './measures'
import { isOccurrenceRecord, isRecordOf, plainTask } from './recurring'
import { keptIds } from './subtasks'
import type { Effect, GoalMetricEntry, HabitTally, Stat, Task } from './types'

export type Band = 'very_bad' | 'bad' | 'ok' | 'good' | 'excellent'
export const BANDS: readonly Band[] = ['very_bad', 'bad', 'ok', 'good', 'excellent']
const DEFAULT_BOUNDS = [20, 40, 60, 80] as const

/** The slow part's half-life in days for "How long it lasts" (M4); the fast part halves every 5 days. */
const HALF_LIFE: Record<string, number> = { days: 14, weeks: 42, months: 120 }
const FAST_HALF_LIFE = 5

type BandFields = Pick<Stat, 'band_bad' | 'band_ok' | 'band_good' | 'band_excellent'>

/** Where Bad, OK, Good and Excellent start; the defaults when they are not rising within 0 to 100. */
export function bandBounds(stat: Partial<BandFields>): readonly [number, number, number, number] {
  const b = [stat.band_bad, stat.band_ok, stat.band_good, stat.band_excellent]
  const ok = b.every((x) => typeof x === 'number' && x >= 0 && x <= 100) && b[0]! < b[1]! && b[1]! < b[2]! && b[2]! < b[3]!
  return ok ? (b as [number, number, number, number]) : DEFAULT_BOUNDS
}

/** A level's band. */
export function bandOf(level: number, stat: Partial<BandFields>): Band {
  const b = bandBounds(stat)
  let i = 0
  while (i < 4 && level >= b[i]) i++
  return BANDS[i]
}

export interface StatLevel {
  date: string
  level: number
  /** On a day the level was set by hand (fork change stat-set): how far the set moved it. */
  set?: number
}

/**
 * A stat's level each day from `from` (the day it was made) to `today` (D3, M4): the
 * baseline plus a fast and a slow part. Each day both parts decay, then take half the
 * day's points each; past 0 or 100 both shrink in proportion so the level sits there.
 */
export function statLevels(stat: Pick<Stat, 'baseline' | 'lasts'>, from: string, today: string, points: ReadonlyMap<string, number>, sets?: ReadonlyMap<string, number>): StatLevel[] {
  const base = Math.min(100, Math.max(0, stat.baseline))
  const fastKeep = 0.5 ** (1 / FAST_HALF_LIFE)
  const slowKeep = 0.5 ** (1 / (HALF_LIFE[stat.lasts] ?? HALF_LIFE.weeks))
  let fast = 0
  let slow = 0
  const out: StatLevel[] = []
  for (let d = from; d <= today; d = addDaysISO(d, 1)) {
    fast *= fastKeep
    slow *= slowKeep
    const p = points.get(d) ?? 0
    fast += p / 2
    slow += p / 2
    const level = base + fast + slow
    if ((level > 100 || level < 0) && fast + slow !== 0) {
      const k = ((level > 100 ? 100 : 0) - base) / (fast + slow)
      fast *= k
      slow *= k
    }
    // Set by hand (fork change stat-set): the level that day, after its points, fading back as a fresh change would.
    const set = sets?.get(d)
    if (set !== undefined) {
      const before = base + fast + slow
      fast = slow = (Math.min(100, Math.max(0, set)) - base) / 2
      out.push({ date: d, level: base + fast + slow, set: base + fast + slow - before })
      continue
    }
    out.push({ date: d, level: base + fast + slow })
  }
  return out
}

/** What a stat reads besides its effects. `readings` are each measure's readings as its page shows them. */
export interface StatData {
  tasks: readonly Task[]
  tallies: readonly HabitTally[]
  habitOpts?: HabitOptions
  projects: readonly { id: string; parent_id: string | null; deleted_at: number | null }[]
  labels: readonly { id: string; deleted_at: number | null }[]
  measures: readonly { id: string; kind: string; deleted_at: number | null }[]
  readings: ReadonlyMap<string, readonly GoalMetricEntry[]>
  /** The owner's logical day of an instant. */
  dayOf: (ms: number) => string
  /** The levels set by hand, by stat and day (statSets). */
  sets?: ReadonlyMap<string, ReadonlyMap<string, number>>
}

/**
 * The levels set by hand (fork change stat-set): an entry with a stat, mode "set" and a
 * date; of two on one day the later one counts. The Go twin is statSets in internal/agenttools.
 */
export function statSets(entries: readonly Pick<GoalMetricEntry, 'stat_id' | 'mode' | 'date' | 'value' | 'created_at' | 'deleted_at'>[]): Map<string, Map<string, number>> {
  const latest = new Map<string, Map<string, { value: number; at: number }>>()
  for (const e of entries) {
    if (e.deleted_at || !e.stat_id || !e.date || e.mode !== 'set') continue
    const days = latest.get(e.stat_id) ?? new Map<string, { value: number; at: number }>()
    latest.set(e.stat_id, days)
    const old = days.get(e.date)
    if (!old || e.created_at >= old.at) days.set(e.date, { value: e.value, at: e.created_at })
  }
  return new Map([...latest].map(([id, days]) => [id, new Map([...days].map(([d, x]) => [d, x.value]))]))
}

/** One effect's share of a day: its points after the cap, and how many times it fired. */
export interface StatPart {
  effectId: string
  points: number
  count: number
  /** What earned the points when it is not the effect's own trigger: "tiny" for a done rule's half points. */
  trigger?: string
}

/** The source, trigger pairs a stat reads (D2); any other effect is ignored, one written by a newer client too. */
const TRIGGERS: Record<string, readonly string[]> = {
  activity: [''], habit: ['done', 'tiny', 'missed'], task: [''], label: ['done', 'overdue'], project: ['done', 'overdue'], measure: ['over', 'under'],
}

/** The effects on a stat that count: not deleted, a known source and trigger, a live source. */
export function statEffects(statId: string, effects: readonly Effect[], data: Pick<StatData, 'tasks' | 'projects' | 'labels' | 'measures'>): Effect[] {
  const tasks = new Map(data.tasks.map((t) => [t.id, t]))
  const live = (kind: string, id: string): boolean => {
    if (kind === 'activity') { const t = tasks.get(id); return !!t && isOpenActivity(t) }
    if (kind === 'habit' || kind === 'task') { const t = tasks.get(id); return !!t && !t.deleted_at }
    const rows: readonly { id: string; deleted_at: number | null }[] = kind === 'label' ? data.labels : kind === 'project' ? data.projects : data.measures
    const row = rows.find((r) => r.id === id)
    return !!row && !row.deleted_at
  }
  return effects
    .filter((e) => !e.deleted_at && e.target_kind === 'stat' && e.target_id === statId && e.amount !== 0)
    .filter((e) => TRIGGERS[e.source_kind]?.includes(e.trigger ?? '') && live(e.source_kind, e.source_id))
    .sort((a, b) => a.position - b.position || a.created_at - b.created_at || (a.id < b.id ? -1 : 1))
}

/**
 * Each day's points of a stat from `from` to `today` (D3): every effect's count and
 * points on each day, after its daily cap. Days are the owner's logical days.
 */
export function statPoints(statId: string, effects: readonly Effect[], data: StatData, from: string, today: string): Map<string, StatPart[]> {
  const out = new Map<string, StatPart[]>()
  if (from > today) return out
  const byId = new Map(data.tasks.map((t) => [t.id, t]))
  const list = statEffects(statId, effects, data)
  const add = (e: Effect, perDay: ReadonlyMap<string, { points: number; count: number; tiny?: boolean }>) => {
    for (const [date, v] of perDay) {
      if (date < from || date > today || !v.points) continue
      const cap = e.cap == null ? null : Math.abs(e.cap)
      const points = cap === null ? v.points : Math.sign(v.points) * Math.min(Math.abs(v.points), cap)
      if (!points) continue
      const parts = out.get(date) ?? []
      parts.push({ effectId: e.id, points, count: v.count, ...(v.tiny ? { trigger: 'tiny' } : {}) })
      out.set(date, parts)
    }
  }
  const ctx: DayContext = { byId }
  for (const e of list) add(e, effectDays(e, list, data, ctx, from, today))
  return out
}

/** What `effectDays` builds once per calculation. */
interface DayContext {
  byId: ReadonlyMap<string, Task>
  kept?: Set<string>
  trashed?: Set<string>
}

/**
 * One effect's days from `from` to `today`, before its cap: the points it gives and
 * how many times it fired each day. `list` is the stat's effects, for a habit's tiny rule.
 */
function effectDays(e: Effect, list: readonly Effect[], data: StatData, ctx: DayContext, from: string, today: string): Map<string, { points: number; count: number; tiny?: boolean }> {
  const byId = ctx.byId
  const days = new Map<string, { points: number; count: number; tiny?: boolean }>()
  const bump = (date: string, points: number, count = 1) => {
    const v = days.get(date) ?? { points: 0, count: 0 }
    v.points += points
    v.count += count
    days.set(date, v)
  }
  if (e.source_kind === 'activity') {
    const serving = servingOf(byId.get(e.source_id)!)
    for (const [date, total] of dayTotals(e.source_id, data.tallies)) bump(date, (total / serving) * e.amount, total / serving)
  } else if (e.source_kind === 'habit') {
    const series = byId.get(e.source_id)!
    const cells = habitDays(series, data.tasks, addDaysISO(from, -1), today, today, { ...data.habitOpts, tallies: data.tallies })
    const goal = habitGoal(series)
    // A finished series: completing its last occurrence wrote no record, so its due day
    // takes the series' own mark, and the days after it are not the habit's.
    const last = series.completed_at ? series.due?.date : undefined
    const lastMark = series.skipped ? (series.failed ? 'failed' : 'skipped') : series.tiny ? 'tiny' : 'done'
    // With no tiny effect of its own, a tiny day gets half of done's points (M3).
    const tinyToo = e.trigger === 'done' && !list.some((x) => x.source_kind === 'habit' && x.source_id === e.source_id && x.trigger === 'tiny')
    for (const cell of cells) {
      if (last && cell.date > last) continue
      const c = last && cell.date === last && (cell.state === 'pending' || cell.state === 'blank' || cell.state === 'missed' || cell.state === 'upcoming') ? { ...cell, state: lastMark } : cell
      if (e.trigger === 'missed') {
        // On the day itself: a missed day is known once it is over, and its points go back to it.
        if (c.state === 'failed' || c.state === 'slipped' || (c.state === 'missed' && c.date < today)) bump(c.date, e.amount)
      } else if (e.trigger === 'tiny') {
        if (c.state === 'tiny') bump(c.date, e.amount)
      } else if (c.state === 'tiny') {
        if (tinyToo) { bump(c.date, e.amount / 2); days.get(c.date)!.tiny = true }
      } else if (!e.holds && goal > 0 && c.amount && c.state !== 'skipped' && c.state !== 'failed' && c.state !== 'missed') {
        bump(c.date, (e.amount * c.amount) / goal)
      } else if (c.state === 'done') {
        bump(c.date, e.amount)
      }
    }
  } else if (e.source_kind === 'task') {
    const task = byId.get(e.source_id)!
    if (task.completed_at && !task.skipped && !task.failed && !task.slipped) bump(data.dayOf(task.completed_at), e.amount)
    for (const r of data.tasks) {
      if (r.deleted_at || !r.completed_at || r.skipped || r.failed || r.slipped || !isRecordOf(task.id, r)) continue
      bump(data.dayOf(r.completed_at), e.amount)
    }
  } else if (e.source_kind === 'label' || e.source_kind === 'project') {
    const inScope = e.source_kind === 'label' ? labelled(e.source_id) : withinProject(e.source_id, data.projects)
    const kept = (ctx.kept ??= keptIds(data.tasks, (id) => byId.get(id)))
    const trashed = (ctx.trashed ??= new Set(data.projects.filter((p) => p.deleted_at).map((p) => p.id)))
    // Overdue days add up as runs: +1 where a task becomes late, −1 the day after it stops.
    const runs = new Map<string, number>()
    for (const t of data.tasks) {
      if (t.deleted_at || kept.has(t.id) || (t.project_id && trashed.has(t.project_id)) || !plainTask(t, byId) || !inScope(t)) continue
      if (e.trigger === 'done') {
        if (t.completed_at && !t.skipped && !t.failed && !t.slipped) bump(data.dayOf(t.completed_at), e.amount)
        continue
      }
      // Overdue: every whole day after its date, until the day before it was done (or today).
      // A done occurrence's record is history; an open one (a moved occurrence) is late on its own date.
      const due = t.due?.date
      if (!due || (isOccurrenceRecord(t) && t.completed_at)) continue
      const done = t.completed_at ? addDaysISO(data.dayOf(t.completed_at), -1) : today
      const start = addDaysISO(due, 1) < from ? from : addDaysISO(due, 1)
      const end = done < today ? done : today
      if (start > end) continue
      runs.set(start, (runs.get(start) ?? 0) + 1)
      const after = addDaysISO(end, 1)
      runs.set(after, (runs.get(after) ?? 0) - 1)
    }
    let late = 0
    for (let d = from; d <= today; d = addDaysISO(d, 1)) {
      late += runs.get(d) ?? 0
      if (late) bump(d, e.amount * late, late)
    }
  } else if (e.source_kind === 'measure') {
    const kind = data.measures.find((m) => m.id === e.source_id)!.kind
    const readings = data.readings.get(e.source_id) ?? []
    for (let d = from; d <= today; d = addDaysISO(d, 1)) {
      const v = measureValueAt(kind, readings, d)
      if (v !== null && (e.trigger === 'over' ? v > e.threshold : v < e.threshold)) bump(d, e.amount)
    }
  }
  return days
}

function labelled(labelId: string): (t: Task) => boolean {
  return (t) => t.labels?.includes(labelId) ?? false
}

/** A project and its sub-projects, at any depth. */
function withinProject(projectId: string, projects: StatData['projects']): (t: Task) => boolean {
  const children = new Map<string, string[]>()
  for (const p of projects) if (p.parent_id && !p.deleted_at) children.set(p.parent_id, [...(children.get(p.parent_id) ?? []), p.id])
  const ids = new Set<string>()
  const walk = (id: string) => { if (ids.has(id)) return; ids.add(id); for (const c of children.get(id) ?? []) walk(c) }
  walk(projectId)
  return (t) => !!t.project_id && ids.has(t.project_id)
}

/** Each day's total points. */
export function dailyPoints(parts: ReadonlyMap<string, readonly StatPart[]>): Map<string, number> {
  const out = new Map<string, number>()
  for (const [d, list] of parts) out.set(d, list.reduce((a, p) => a + p.points, 0))
  return out
}

/** What moved a stat on one day: each effect's share. */
export interface StatDay {
  date: string
  parts: readonly StatPart[]
  total: number
}

export interface StatSummary {
  level: number
  band: Band
  /** Today's level less the level the day before the period (the baseline when the stat is newer). */
  change: number
  /** The daily levels over the period (from the stat's first day when it is newer). */
  spark: number[]
  /** The days of the period with points, newest first. */
  moved: StatDay[]
  /** What fading did over the period: the change less the period's points and sets. */
  drift: number
  /** How far levels set by hand moved it over the period (fork change stat-set). */
  set?: number
}

/** A stat over the last `weeks` weeks to `today` (D3): what the tab and a stat's page show. */
export function statSummary(stat: Pick<Stat, 'baseline' | 'band_bad' | 'band_ok' | 'band_good' | 'band_excellent'>, levels: readonly StatLevel[], parts: ReadonlyMap<string, readonly StatPart[]>, weeks: number, today: string): StatSummary {
  const start = addDaysISO(today, -7 * weeks + 1)
  const before = addDaysISO(start, -1)
  const base = Math.min(100, Math.max(0, stat.baseline))
  const level = levels.at(-1)?.level ?? base
  const prior = levels.find((l) => l.date === before)?.level ?? base
  const moved: StatDay[] = []
  let points = 0
  for (const [date, list] of parts) {
    if (date < start || date > today) continue
    const total = list.reduce((a, p) => a + p.points, 0)
    if (!total && !list.length) continue
    points += total
    moved.push({ date, parts: list, total })
  }
  moved.sort((a, b) => (a.date < b.date ? 1 : -1))
  const change = level - prior
  // A level set by hand is its own part, not fading (fork change stat-set).
  const set = levels.reduce((sum, l) => (l.set !== undefined && l.date >= start ? sum + l.set : sum), 0)
  return { level, band: bandOf(level, stat), change, spark: levels.filter((l) => l.date >= start).map((l) => l.level), moved, drift: change - points - set, ...(set ? { set } : {}) }
}

// ── Measured stats (OpenSpec change stats-measured, D2) ──────────────────────

/** An estimate's half-life in days for "How fast it fades" (M5, Q1). */
const FADE_HALF_LIFE: Record<string, number> = { slow: 63, normal: 35, fast: 14 }
/** Days after a holding action or a reading before an estimate fades. */
export const HOLD_GRACE = 7
/** The share of the gap to the tested value a holding day wins back. */
export const REGAIN = 0.2
/** A measured stat's default bands: Excellent is at or past the target (M7). */
export const MEASURED_BOUNDS = [25, 50, 75, 100] as const

export type MeasuredRead = 'estimate' | 'average' | 'latest'

type MeasuredFields = Pick<Stat, 'zero' | 'hundred' | 'floor' | 'fade'>

/** A measured stat's day: the value it read (E), its level, and what happened. */
export interface MeasuredDay {
  date: string
  value: number
  level: number
  /** The last tested value and its day (an estimate only). */
  tested: number | null
  testedOn: string | null
  /** A reading that day; or, for an estimate, a holding day that won some back, or a fading day. */
  event: 'reading' | 'regain' | 'fade' | null
  /** What a regaining day won back, in the measure's unit. */
  regained: number
  /** The holding effects of the day. */
  holders: readonly string[]
}

/** The level of a value between zero (0) and hundred (100): never below 0, no top. */
export function measuredLevel(stat: Pick<Stat, 'zero' | 'hundred'>, value: number): number | null {
  if (stat.zero == null || stat.hundred == null) return null
  if (stat.hundred === stat.zero) return 0
  return Math.max(0, (100 * (value - stat.zero)) / (stat.hundred - stat.zero))
}

export function rollingLevels(stat: Pick<Stat, 'zero' | 'hundred' | 'window_days' | 'rate_period'>, amounts: ReadonlyMap<string, number>, confirmed: ReadonlySet<string> | undefined, from: string, today: string) {
  const days: MeasuredDay[] = []
  const span = stat.window_days ?? 14
  let count = 0, sum = 0
  if (!Number.isSafeInteger(span) || span < 1 || stat.zero == null || stat.hundred == null || stat.zero === stat.hundred) return { days, count }
  const included = (date: string) => confirmed ? confirmed.has(date) : date < today || amounts.has(date)
  let index = 0
  for (let date = from; date <= today; date = addDaysISO(date, 1)) {
    if (index++ >= span) {
      const expired = addDaysISO(date, -span)
      if (included(expired)) {
        sum -= amounts.get(expired) ?? 0
        if (--count === 0) sum = 0
      }
    }
    if (included(date)) {
      sum += amounts.get(date) ?? 0
      count++
    }
    if (!count) continue
    const value = sum / count * (stat.rate_period === 'week' ? 7 : 1)
    days.push({ date, value, level: measuredLevel(stat, value)!, tested: null, testedOn: null, event: null, regained: 0, holders: [] })
  }
  return { days, count }
}

/** How a stat reads its measure: an automatic measure or a habit number always its latest value. */
export function readOf(stat: Pick<Stat, 'read' | 'measure_id'>, measureKind: string | null): MeasuredRead {
  if (!measureKind || measureKind === 'automatic' || stat.measure_id?.startsWith('habit:')) return 'latest'
  return stat.read === 'average' ? 'average' : 'estimate'
}

/** A measure's value on each day it has a reading (a counted one's running total). */
export function measureDayValues(kind: string, readings: readonly GoalMetricEntry[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const r of runningValues(kind, readings)) if (r.date) out.set(r.date, r.value)
  return out
}

/** The holding effects of a measured stat: not deleted, a source that can hold, still there. */
export function holdEffects(statId: string, effects: readonly Effect[], data: Pick<StatData, 'tasks' | 'projects' | 'labels'>): Effect[] {
  const tasks = new Map(data.tasks.map((t) => [t.id, t]))
  const live = (e: Effect): boolean => {
    switch (e.source_kind) {
      case 'activity': { const t = tasks.get(e.source_id); return !!t && isOpenActivity(t) }
      case 'habit': case 'task': { const t = tasks.get(e.source_id); return !!t && !t.deleted_at }
      case 'label': return data.labels.some((l) => l.id === e.source_id && !l.deleted_at)
      case 'project': return data.projects.some((p) => p.id === e.source_id && !p.deleted_at)
      default: return false
    }
  }
  return effects
    .filter((e) => !e.deleted_at && e.holds && e.target_kind === 'stat' && e.target_id === statId && live(e))
    .sort((a, b) => a.position - b.position || a.created_at - b.created_at || (a.id < b.id ? -1 : 1))
}

/** Each day from `from` to `today` with a holding action, and which effects held it. */
export function holdDays(statId: string, effects: readonly Effect[], data: StatData, from: string, today: string): Map<string, string[]> {
  const out = new Map<string, string[]>()
  if (from > today) return out
  const ctx: DayContext = { byId: new Map(data.tasks.map((t) => [t.id, t])) }
  for (const e of holdEffects(statId, effects, data)) {
    // Held is "it happened": a habit done or tiny, a label or project task done.
    const as: Effect = { ...e, amount: 1, trigger: e.source_kind === 'habit' || e.source_kind === 'label' || e.source_kind === 'project' ? 'done' : '' }
    for (const [date, v] of effectDays(as, [as], data, ctx, from, today)) {
      if (date < from || date > today || v.count <= 0) continue
      out.set(date, [...(out.get(date) ?? []), e.id])
    }
  }
  return out
}

/**
 * A measured stat's days from its first reading to `today` (M5): an estimate that fades
 * towards the floor without holding actions and wins some back on holding days, the mean
 * of the last 7 days, or the latest value. Empty before the first reading.
 */
export function measuredLevels(stat: MeasuredFields, read: MeasuredRead, values: ReadonlyMap<string, number>, holds: ReadonlyMap<string, readonly string[]>, today: string): MeasuredDay[] {
  const dates = [...values.keys()].filter((d) => d <= today).sort()
  if (!dates.length || stat.zero == null || stat.hundred == null) return []
  const floor = stat.floor ?? stat.zero
  const keep = 0.5 ** (1 / (FADE_HALF_LIFE[stat.fade ?? "normal"] ?? FADE_HALF_LIFE.normal))
  const out: MeasuredDay[] = []
  let e = 0
  let tested: number | null = null
  let testedOn: string | null = null
  let active = ''
  const window: string[] = []
  for (let d = dates[0]; d <= today; d = addDaysISO(d, 1)) {
    const v = values.get(d)
    const holders = holds.get(d) ?? []
    let event: MeasuredDay['event'] = v !== undefined ? 'reading' : null
    let regained = 0
    if (read === 'average') {
      if (v !== undefined) window.push(d)
      while (window.length && window[0] < addDaysISO(d, -6)) window.shift()
      if (window.length) e = window.reduce((a, x) => a + values.get(x)!, 0) / window.length
    } else if (read === 'latest' || v !== undefined) {
      if (v !== undefined) { e = v; tested = v; testedOn = d }
    } else {
      if (holders.length) active = d
      // The first 7 days after a holding action or a reading are grace.
      if (!active || active < addDaysISO(d, -HOLD_GRACE)) {
        const next = floor + (e - floor) * keep
        if (next !== e) event = 'fade'
        e = next
      }
      if (holders.length && tested !== null && e < tested) {
        regained = (tested - e) * REGAIN
        e += regained
        event = 'regain'
      }
    }
    if (read === 'estimate' && (v !== undefined || holders.length)) active = d
    out.push({ date: d, value: e, level: measuredLevel(stat, e)!, tested: read === 'estimate' ? tested : null, testedOn: read === 'estimate' ? testedOn : null, event, regained, holders })
  }
  return out
}

/** One day of a measured stat's "What moved it": a reading or a holding day that won some back. */
export interface MeasuredMove {
  date: string
  kind: 'reading' | 'regain'
  /** The reading, or what was won back. */
  value: number
  /** The level's change that day. */
  points: number
  holders: readonly string[]
}

export interface MeasuredSummary {
  level: number | null
  band: Band | null
  change: number
  spark: number[]
  moved: MeasuredMove[]
  /** What fading did to the level over the period. */
  drift: number
  /** Today's value read (E); for an estimate, the last test and its day. */
  value: number | null
  tested: number | null
  testedOn: string | null
}

/** A measured stat over the last `weeks` weeks to `today`. */
export function measuredSummary(stat: BandFields, days: readonly MeasuredDay[], weeks: number, today: string): MeasuredSummary {
  const last = days.at(-1)
  if (!last) return { level: null, band: null, change: 0, spark: [], moved: [], drift: 0, value: null, tested: null, testedOn: null }
  const start = addDaysISO(today, -7 * weeks + 1)
  const before = days.find((x) => x.date === addDaysISO(start, -1)) ?? days.find((x) => x.date >= start) ?? last
  const moved: MeasuredMove[] = []
  let drift = 0
  for (let i = 0; i < days.length; i++) {
    const x = days[i]
    if (x.date < start) continue
    const delta = x.level - (days[i - 1]?.level ?? x.level)
    if (x.event === 'fade') drift += delta
    else if (x.event === 'reading') moved.push({ date: x.date, kind: 'reading', value: x.value, points: delta, holders: x.holders })
    else if (x.event === 'regain') moved.push({ date: x.date, kind: 'regain', value: x.regained, points: delta, holders: x.holders })
  }
  moved.sort((a, b) => (a.date < b.date ? 1 : -1))
  return {
    level: last.level, band: bandOf(last.level, stat), change: last.level - before.level, spark: days.filter((x) => x.date >= start).map((x) => x.level),
    moved, drift, value: last.value, tested: last.tested, testedOn: last.testedOn,
  }
}
