// Stats (OpenSpec change stats, D3): a stat's daily points from what the owner
// did, and its level from those points. Pure and computed, never stored; the Go
// twin is internal/stats, and both run web/src/lib/statLevel.vectors.json.
import { dayTotals, isOpenActivity, servingOf } from './activities'
import { addDaysISO } from './dateParts'
import { habitDays, habitGoal, type HabitOptions } from './habits'
import { measureValueAt } from './measures'
import { isOccurrenceRecord, isRecordOf } from './recurring'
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
}

/**
 * A stat's level each day from `from` (the day it was made) to `today` (D3, M4): the
 * baseline plus a fast and a slow part. Each day both parts decay, then take half the
 * day's points each; past 0 or 100 both shrink in proportion so the level sits there.
 */
export function statLevels(stat: Pick<Stat, 'baseline' | 'lasts'>, from: string, today: string, points: ReadonlyMap<string, number>): StatLevel[] {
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
}

/** One effect's share of a day: its points after the cap, and how many times it fired. */
export interface StatPart {
  effectId: string
  points: number
  count: number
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

/** A plain task: not a habit, an activity or a habit's record. A record whose series is gone (a deleted habit's check-ins) is not one either. */
function plainTask(t: Task, byId: ReadonlyMap<string, Task>): boolean {
  if (t.habit || t.habit_activity) return false
  if (!t.series_id) return true
  const series = byId.get(t.series_id)
  return !!series && !series.deleted_at && !series.habit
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
  let kept: Set<string> | undefined
  let trashed: Set<string> | undefined
  const add = (e: Effect, perDay: ReadonlyMap<string, { points: number; count: number }>) => {
    for (const [date, v] of perDay) {
      if (date < from || date > today || !v.points) continue
      const cap = e.cap == null ? null : Math.abs(e.cap)
      const points = cap === null ? v.points : Math.sign(v.points) * Math.min(Math.abs(v.points), cap)
      if (!points) continue
      const parts = out.get(date) ?? []
      parts.push({ effectId: e.id, points, count: v.count })
      out.set(date, parts)
    }
  }
  for (const e of list) {
    const days = new Map<string, { points: number; count: number }>()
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
          if (c.state === 'missed' || c.state === 'failed') bump(addDaysISO(c.date, 1), e.amount)
        } else if (e.trigger === 'tiny') {
          if (c.state === 'tiny') bump(c.date, e.amount)
        } else if (c.state === 'tiny') {
          if (tinyToo) bump(c.date, e.amount / 2)
        } else if (goal > 0 && c.amount && c.state !== 'skipped' && c.state !== 'failed' && c.state !== 'missed') {
          bump(c.date, (e.amount * c.amount) / goal)
        } else if (c.state === 'done') {
          bump(c.date, e.amount)
        }
      }
    } else if (e.source_kind === 'task') {
      const task = byId.get(e.source_id)!
      if (task.completed_at && !task.skipped) bump(data.dayOf(task.completed_at), e.amount)
      for (const r of data.tasks) {
        if (r.deleted_at || !r.completed_at || r.skipped || !isRecordOf(task.id, r)) continue
        bump(data.dayOf(r.completed_at), e.amount)
      }
    } else if (e.source_kind === 'label' || e.source_kind === 'project') {
      const inScope = e.source_kind === 'label' ? labelled(e.source_id) : withinProject(e.source_id, data.projects)
      kept ??= keptIds(data.tasks, (id) => byId.get(id))
      trashed ??= new Set(data.projects.filter((p) => p.deleted_at).map((p) => p.id))
      // Overdue days add up as runs: +1 where a task becomes late, −1 the day after it stops.
      const runs = new Map<string, number>()
      for (const t of data.tasks) {
        if (t.deleted_at || kept.has(t.id) || (t.project_id && trashed.has(t.project_id)) || !plainTask(t, byId) || !inScope(t)) continue
        if (e.trigger === 'done') {
          if (t.completed_at && !t.skipped) bump(data.dayOf(t.completed_at), e.amount)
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
    add(e, days)
  }
  return out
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
  /** What fading did over the period: the change less the period's points. */
  drift: number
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
  return { level, band: bandOf(level, stat), change, spark: levels.filter((l) => l.date >= start).map((l) => l.level), moved, drift: change - points }
}
