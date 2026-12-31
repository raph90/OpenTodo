// The Average metric (OpenSpec change goal-average-metric, design D2, D4): one
// normaliser that reads any averaging goal, older kinds included, as settings, and
// one calculation over days or weeks. Pure, from the device's rows, offline too.
import { addDaysISO } from './dates'
import { dayValuesOf } from './habitNotes'
import { amountsOf, habitDays, habitGoal, measureUnit, periodStart, type HabitOptions } from './habits'
import { lineageOf } from './lineage'
import { activityGoalValues } from './activities'
import type { Goal, GoalMetricEntry, Task, Effect } from './types'

export interface AverageSettings {
  /** Entered by hand, or read from a habit's days. */
  /** Hand entries, a habit's numbers, or the activities with an effect on the goal (activities D4). */
  source: 'entries' | 'habit' | 'activities'
  habitId: string | null
  group: 'day' | 'week'
  combine: 'sum' | 'mean'
  /** What an empty day or week counts as; null leaves it out. */
  fill: number | null
  /** 0 = since the start. */
  windowWeeks: number
  target: number
  direction: 'above' | 'below'
  start: number
}

/** The kinds read as Average: today's, and the three older ones (D4). */
const AVERAGE_KINDS: ReadonlySet<string> = new Set(['average', 'running_average', 'daily_rating'])

export function isAverageGoal(goal: Pick<Goal, 'metric_kind'>): boolean {
  return AVERAGE_KINDS.has(goal.metric_kind)
}

/** The goal's Average settings, converting an older kind on read (D4); null for any other goal. */
export function averageSettings(goal: Goal): AverageSettings | null {
  if (!isAverageGoal(goal)) return null
  const target = goal.metric_target ?? 0
  const start = goal.metric_start ?? 0
  if (goal.metric_kind === 'daily_rating') {
    return { source: 'entries', habitId: null, group: 'day', combine: 'mean', fill: null, windowWeeks: 0, target: 10, direction: 'above', start: 0 }
  }
  if (goal.metric_kind === 'running_average') {
    return { source: 'entries', habitId: null, group: 'week', combine: 'mean', fill: null, windowWeeks: Math.max(0, goal.metric_window_weeks), target, direction: goal.metric_direction === 'below' ? 'below' : 'above', start }
  }
  if (!goal.metric_group) {
    // Average of entries scored the distance from its start, so a target under the start was "below".
    return { source: 'entries', habitId: null, group: 'day', combine: 'mean', fill: null, windowWeeks: 0, target, direction: goal.metric_direction === 'below' || target < start ? 'below' : 'above', start }
  }
  const source = goal.metric_source === 'habit' && goal.metric_habit_id ? 'habit' : goal.metric_source === 'activities' ? 'activities' : 'entries'
  return {
    source,
    habitId: goal.metric_habit_id ?? null,
    group: goal.metric_group === 'week' ? 'week' : 'day',
    combine: goal.metric_combine === 'sum' ? 'sum' : 'mean',
    // A day with no logs counts as 0 for activities (spec: Average goals from activities).
    fill: goal.metric_fill ?? (source === 'activities' ? 0 : null),
    windowWeeks: Math.max(0, Math.floor(goal.metric_window_weeks)),
    target,
    direction: goal.metric_direction === 'below' ? 'below' : 'above',
    start,
  }
}

/** A hand-entered goal's values by date. */
export function entryValues(goalId: string, entries: readonly GoalMetricEntry[]): Map<string, number[]> {
  const out = new Map<string, number[]>()
  for (const e of entries) {
    if (e.deleted_at || e.goal_id !== goalId || !e.date || !Number.isFinite(e.value)) continue
    const list = out.get(e.date) ?? []
    list.push(e.value)
    out.set(e.date, list)
  }
  return out
}

export interface HabitSource {
  values: Map<string, number[]>
  /** Whether the habit repeats on a date: a day it does not is left out (spec: weekdays-only habit). */
  repeats: (date: string) => boolean
}

/** A habit's numbers by date: a measured habit's day values, an amount habit's day totals (D2). */
export function habitValues(series: Task, tasks: readonly Task[], from: string, to: string, today: string, opts?: HabitOptions): HabitSource {
  const values = new Map<string, number[]>()
  if (measureUnit(series) !== null) {
    for (const [date, v] of dayValuesOf(series, tasks)) values.set(date, [v])
  } else if (habitGoal(series) > 0) {
    const ids = new Set(lineageOf(series, tasks, true).map((p) => p.task.id))
    for (const [date, v] of amountsOf(ids, opts?.tallies)) values.set(date, [v])
  }
  const due = new Set<string>()
  if (to >= from) {
    for (const c of habitDays(series, tasks, from, to, today, opts)) {
      if (c.state !== 'blank' && c.state !== 'rest' && c.state !== 'skipped' && c.state !== 'upcoming') due.add(c.date)
    }
  }
  return { values, repeats: (date) => due.has(date) || values.has(date) }
}

export interface AverageBucket {
  /** The first and last day of the day or week. */
  start: string
  end: string
  /** Its total or average, the fill when empty, or null when left out. */
  value: number | null
  filled: boolean
  /** The rolling value at its end: the mean of the window's buckets up to it. */
  rolling: number | null
}

export interface AverageResult {
  value: number | null
  score: number
  achieving: boolean
  /** The days or weeks counted, oldest first. */
  buckets: AverageBucket[]
  count: number
  from: string
  to: string
}

/** The longest span a goal reads, in days: ten years, more than the form's 520-week window. */
const MAX_DAYS = 3660

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0)

/** Score of a value: the distance from start to target (spec rule 5); a Below goal without a start above its target scores target ÷ value. */
export function averageScore(s: Pick<AverageSettings, 'target' | 'start' | 'direction'>, value: number | null): number {
  if (value === null) return 0
  if (s.direction === 'below' && s.start <= s.target) return value <= s.target ? 1 : value > 0 ? clamp01(s.target / value) : 1
  if (s.target === s.start) return (s.direction === 'below' ? value <= s.target : value >= s.target) ? 1 : 0
  return clamp01((value - s.start) / (s.target - s.start))
}

export interface AverageBounds {
  today: string
  /** The goal's start date, or null to start at its first value. */
  goalStart: string | null
  goalEnd: string | null
  weekStart?: number
  /** A calendar period shown in place of the window. */
  period?: { start: string; end: string }
  /** A parent's window (D3). */
  within?: { start: string; end: string }
}

/** The goal's value over its finished days or weeks (spec rules 1-5). */
export function averageOf(s: AverageSettings, values: ReadonlyMap<string, number[]>, b: AverageBounds, repeats?: (date: string) => boolean): AverageResult {
  const ws = b.weekStart ?? 1
  const week = s.group === 'week'
  // Rule 1: finished days and weeks; today once it has a value (daily); the current week below, once it helps.
  const lastFinished = week ? addDaysISO(periodStart(b.today, 'week', ws), -1) : values.has(b.today) ? b.today : addDaysISO(b.today, -1)
  let first: string | null = b.goalStart
  if (!first) for (const d of values.keys()) if (!first || d < first) first = d
  // Nothing anchors the window (no start date, no value): no days to count, so no value.
  if (!first) return { value: null, score: 0, achieving: false, buckets: [], count: 0, from: lastFinished, to: lastFinished }
  let from = first
  let to = lastFinished
  if (b.goalEnd && b.goalEnd < to) to = b.goalEnd
  if (b.period) {
    if (b.period.start > from) from = b.period.start
    if (b.period.end < to) to = b.period.end
  } else if (s.windowWeeks > 0) {
    const windowStart = week ? addDaysISO(periodStart(lastFinished, 'week', ws), -7 * (s.windowWeeks - 1)) : addDaysISO(lastFinished, 1 - 7 * s.windowWeeks)
    if (windowStart > from) from = windowStart
  }
  if (b.within) {
    if (b.within.start > from) from = b.within.start
    if (b.within.end < to) to = b.within.end
  }
  // The longest supported span (a window of 520 weeks): older days are left out, never the newest.
  const oldest = addDaysISO(to, -MAX_DAYS)
  if (from < oldest) from = oldest
  // A week counts only the days inside the goal's, period's or parent's bounds.
  const lower = from
  if (week) from = periodStart(from, 'week', ws)

  // An activities mean fills each empty day, so it is per day, not per logged day. A sum,
  // and every other source, fills only an empty bucket (PR #80 review).
  const dayFill = s.source === 'activities' && s.fill !== null && s.combine === 'mean'
  const combine = (list: readonly number[]) => {
    const sum = list.reduce((a, v) => a + v, 0)
    return s.combine === 'sum' ? sum : sum / list.length
  }
  const buckets: AverageBucket[] = []
  if (to >= from) {
    const step = week ? 7 : 1
    for (let d = from; d <= to; d = addDaysISO(d, step)) {
      const end = week ? addDaysISO(d, 6) : d
      if (week && end > lastFinished) break
      const list: number[] = []
      let empty = 0
      for (let i = 0; i < step; i++) {
        const day = addDaysISO(d, i)
        if (day < lower || day > to) continue
        const v = values.get(day)
        if (v) list.push(...v)
        else empty++
      }
      // Activities: a day of the week with nothing logged counts as the fill (0), so a
      // mean is per day, not per logged day (PR #78 review). A wholly empty week stays filled.
      if (week && dayFill && list.length) for (let i = 0; i < empty; i++) list.push(s.fill!)
      if (!week && !list.length && repeats && !repeats(d)) continue
      const value = list.length ? combine(list) : s.fill
      buckets.push({ start: d, end, value, filled: !list.length && s.fill !== null, rolling: null })
    }
  }
  // The week in progress joins once it helps (goal-live-progress D4): it moves the value toward
  // the target's direction, or meets the target when no week has finished. A total that must stay
  // Below waits for the week to end, since a part of a week always looks low.
  if (week && !(s.combine === 'sum' && s.direction === 'below')) {
    const cur = periodStart(b.today, 'week', ws)
    let last = b.today
    for (const bound of [b.goalEnd, b.period?.end, b.within?.end]) if (bound && bound < last) last = bound
    const list: number[] = []
    let logged = cur
    let any = false
    for (let day = cur; day <= last; day = addDaysISO(day, 1)) {
      const v = day >= lower ? values.get(day) : undefined
      if (v) { list.push(...v); logged = day; any = true }
      // Finished days of the week with nothing logged count as the fill; today only once logged.
      // A filled day moves a mean, so the point is dated at the last day it includes.
      else if (dayFill && day >= lower && day < b.today) { list.push(s.fill!); logged = day }
    }
    if (any) {
      const v = combine(list)
      const kept = buckets.filter((x) => x.value !== null)
      // A window of N weeks then holds this week and the N−1 before it.
      const drop = s.windowWeeks > 0 && !b.period && buckets.length >= s.windowWeeks ? buckets[0] : null
      const before = kept.length ? kept.reduce((a, x) => a + x.value!, 0) / kept.length : null
      const rest = kept.filter((x) => x !== drop)
      const after = (rest.reduce((a, x) => a + x.value!, 0) + v) / (rest.length + 1)
      const better = s.direction === 'below' ? (before === null ? after <= s.target : after < before) : (before === null ? after >= s.target : after > before)
      if (better) {
        if (drop) buckets.shift()
        // Dated at its last logged day: never after today or the deadline, and unmoved by reopening later.
        buckets.push({ start: cur, end: logged, value: v, filled: false, rolling: null })
        if (buckets[0].start > from) from = buckets[0].start
        if (logged > to) to = logged
      }
    }
  }
  // The rolling value at the end of each bucket, over the window (or since the start).
  // A calendar period replaces the window, so the line averages the whole period, as the value does.
  const span = s.windowWeeks > 0 && !b.period ? (week ? s.windowWeeks : 7 * s.windowWeeks) : Infinity
  const counted = buckets.filter((x) => x.value !== null)
  let sum = 0
  for (let i = 0; i < counted.length; i++) {
    sum += counted[i].value!
    if (i >= span) sum -= counted[i - span].value!
    counted[i].rolling = sum / Math.min(i + 1, span)
  }
  const value = counted.length ? counted.reduce((a, x) => a + x.value!, 0) / counted.length : null
  const achieving = value !== null && (s.direction === 'below' ? value <= s.target : value >= s.target)
  return { value, score: averageScore(s, value), achieving, buckets, count: counted.length, from, to }
}

/** The goal's values and the days its habit repeats, by its settings. Null for a habit source whose habit is gone. */
export function averageSource(goal: Goal, s: AverageSettings, ctx: { entries: readonly GoalMetricEntry[]; tasks: readonly Task[]; habitOpts?: HabitOptions; effects?: readonly Effect[] }, today: string): HabitSource | null {
  if (s.source === 'entries') return { values: entryValues(goal.id, ctx.entries), repeats: () => true }
  if (s.source === 'activities') return { values: activityGoalValues(goal.id, ctx.effects ?? [], ctx.tasks, [...(ctx.habitOpts?.tallies ?? [])]), repeats: () => true }
  const series = ctx.tasks.find((t) => t.id === s.habitId && !t.deleted_at && t.habit)
  if (!series) return null
  // The schedule covers the range averageOf reads: from the goal's start, else the first value.
  const probe = habitValues(series, ctx.tasks, today, today, today, ctx.habitOpts)
  let first = goal.start_date
  if (!first) for (const d of probe.values.keys()) if (!first || d < first) first = d
  const from = !first || first < addDaysISO(today, -MAX_DAYS) ? addDaysISO(today, -MAX_DAYS) : first
  return habitValues(series, ctx.tasks, from, today, today, ctx.habitOpts)
}
