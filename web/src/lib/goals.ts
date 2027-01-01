// Pure device-side goal progress, pace, chart data and period windowing
// (OpenSpec change goals, design D2). Works 100% offline from local rows.
import { addDaysISO, weekStartOf } from './dates'
import { formatMinutes } from './duration'
import { averageOf, averageScore, averageSettings, averageSource, isAverageGoal, type AverageResult } from './goalAverage'
import { projectSubtree } from './projectSubtree'
import { plainTask } from './recurring'
import { goalRelationships } from './goalRelationships'
import { dayStateOf } from './habitDay'
import { habitRowsOf, habitTarget, periodStart, type HabitOptions } from './habits'
import type { Goal, GoalLink, GoalMetricEntry, Label, Project, Task, Effect } from './types'

// Duration readings, starts and targets use the existing numeric fields in minutes.
export const DURATION_UNIT = 'h:mm'

export type GoalPeriod = 'week' | 'month' | 'quarter' | 'year' | 'whole'

export interface GoalEvalContext {
  relationships?: ReturnType<typeof goalRelationships>
  goals: readonly Goal[]
  links: readonly GoalLink[]
  entries: readonly GoalMetricEntry[]
  tasks: readonly Task[]
  /** Every workspace's tasks: an Average goal reads its habit wherever it lives (goal-average-metric D2). */
  allTasks?: readonly Task[]
  directTasks?: ReadonlyMap<string, Task>
  projects: readonly Project[]
  labels: readonly Label[]
  habitOpts?: HabitOptions
  /** What activities move (activities D3): an Average goal "from activities" reads them. */
  effects?: readonly Effect[]
  record?: (id: string, date: string, score: number) => void
}

export interface GoalItemScore {
  childProgress?: number
  id: string
  kind: 'task' | 'habit' | 'project' | 'label' | 'metric' | 'subgoal'
  /** What a linked item points at: the habit, task, project or label (its link is `id`). */
  target?: string
  label: string
  score: number // 0..1
  weight: number
  detail: string
  /** An Average goal's days or weeks counted, its value against its target, and the result (goal-average-metric D2). */
  average?: { count: number; detail: string; group?: 'day' | 'week'; result?: AverageResult }
}

export interface GoalEvaluation {
  carry?: boolean
  progress: number // 0..1
  expectedPace: number // 0..1
  onPace: boolean
  windowStart: string
  windowEnd: string
  history?: { date: string; value: number }[]
  items: GoalItemScore[]
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0)

function daysBetween(a: string, b: string): number {
  const ta = Date.parse(`${a}T00:00:00Z`)
  const tb = Date.parse(`${b}T00:00:00Z`)
  return Math.round((tb - ta) / 86_400_000)
}

/** Older goals can have no start date. Use the first reading so pace doesn't restart each morning. */
export function metricStartDate(goal: Goal, entries: readonly GoalMetricEntry[], today: string): string {
  if (goal.start_date) return goal.start_date
  let first = today
  for (const e of entries) if (e.goal_id === goal.id && !e.deleted_at && e.date && e.date < first) first = e.date
  return first
}

export function periodWindow(goal: Pick<Goal, 'start_date' | 'target_date'>, period: GoalPeriod, today: string): { start: string; end: string } {
  const gStart = goal.start_date ?? today
  if (period === 'whole') return { start: gStart, end: goal.target_date ?? today }
  const { start, end } = calendarWindow(period, today)
  const gEnd = goal.target_date ?? end
  const clampedStart = start < gStart ? gStart : start
  const clampedEnd = end > gEnd ? gEnd : end
  return { start: clampedStart, end: clampedEnd < clampedStart ? clampedStart : clampedEnd }
}

export function calendarWindow(period: Exclude<GoalPeriod, 'whole'>, today: string) {
  const d = new Date(`${today}T00:00:00Z`)
  let start = today
  let end = today
  if (period === 'week') {
    start = weekStartOf(today)
    end = addDaysISO(start, 6)
  } else if (period === 'month') {
    const y = d.getUTCFullYear()
    const m = d.getUTCMonth()
    start = `${y}-${String(m + 1).padStart(2, '0')}-01`
    const last = new Date(Date.UTC(y, m + 1, 0))
    end = last.toISOString().slice(0, 10)
  } else if (period === 'quarter') {
    const y = d.getUTCFullYear()
    const q = Math.floor(d.getUTCMonth() / 3)
    start = `${y}-${String(q * 3 + 1).padStart(2, '0')}-01`
    const last = new Date(Date.UTC(y, q * 3 + 3, 0))
    end = last.toISOString().slice(0, 10)
  } else if (period === 'year') {
    const y = d.getUTCFullYear()
    start = `${y}-01-01`
    end = `${y}-12-31`
  }
  return { start, end }
}

/** Share of completed habit periods kept between start and min(end, yesterday) — no carry-over, current period excluded. */
export function scoreHabitForGoal(
  series: Task,
  rows: readonly Task[],
  start: string,
  end: string,
  today: string,
  opts?: HabitOptions,
  record?: (date: string, score: number) => void,
): { score: number; kept: number; total: number } {
  // Today counts once settled (goal-live-progress D1): checked in, failed, skipped, or a target reached.
  const cutoff = end < today ? end : today
  if (cutoff < start) return { score: 0, kept: 0, total: 0 }

  const target = habitTarget(series)
  if (target) {
    // Group completed days into the person's weeks or calendar months; the one holding today counts once its target is met.
    const buckets = new Map<string, { kept: number; periodEnd: string; reached: string | null }>()
    const span = Math.min(daysBetween(start, cutoff), 730)
    for (let i = 0; i <= span; i++) {
      const date = addDaysISO(start, i)
      const d = new Date(`${date}T00:00:00Z`)
      let key: string
      let periodEnd: string
      if (target.period === 'week') {
        // The person's week, as the habit itself counts its target.
        const first = periodStart(date, 'week', opts?.weekStart ?? 1)
        key = first
        periodEnd = addDaysISO(first, 6)
      } else {
        key = date.slice(0, 7)
        const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))
        periodEnd = last.toISOString().slice(0, 10)
      }
      const b = buckets.get(key) ?? { kept: 0, periodEnd, reached: null }
      const st = dayStateOf(series, rows, date, today, opts)
      if (st === 'done' || st === 'tiny') b.kept++
      if (!b.reached && b.kept >= target.target) b.reached = date
      buckets.set(key, b)
    }
    let keptPeriods = 0
    let closed = 0
    for (const b of buckets.values()) {
      const met = b.kept >= target.target
      // The period in progress counts once its target is reached, never against the person before.
      if (b.periodEnd >= today && !met) continue
      if (met) keptPeriods++
      closed++
      // A kept period counts from the day after its target was reached; a missed one from its close.
      record?.(addDaysISO(b.reached ?? b.periodEnd, 1), keptPeriods / closed)
    }
    return { score: closed > 0 ? clamp01(keptPeriods / closed) : 0, kept: keptPeriods, total: closed }
  }

  let kept = 0
  let total = 0
  const span = Math.min(daysBetween(start, cutoff), 730)
  for (let i = 0; i <= span; i++) {
    const date = addDaysISO(start, i)
    const st = dayStateOf(series, rows, date, today, opts)
    // A skip is excused and a failed day counts as missed (habit-failed D3); today waits for a check-in.
    if (st === 'done' || st === 'tiny') {
      kept++
      total++
    } else if (st === 'failed' || st === 'slipped' || (date < today && (st === 'missed' || st === 'partial' || st === 'pending'))) {
      total++
    } else continue
    record?.(addDaysISO(date, 1), kept / total)
  }
  return { score: total > 0 ? clamp01(kept / total) : 0, kept, total }
}

/** An ordinary detached occurrence is a task. A habit record belongs to its series. */
export function goalTasks(tasks: readonly Task[]): Map<string, Task> {
  const byId = new Map(tasks.map((x) => [x.id, x]))
  return new Map(tasks.filter((x) => !x.deleted_at && !x.skipped && !x.recurrence && plainTask(x, byId)).map((x) => [x.id, x]))
}

/** Share of tasks in play that are completed: completed / (completed + open). */
export function scoreTasksForGoal(tasks: readonly Task[], predicate: (t: Task) => boolean): { score: number; done: number; total: number } {
  let done = 0
  let open = 0
  for (const t of tasks) {
    if (t.deleted_at || t.series_id || t.habit) continue
    if (!predicate(t)) continue
    if (t.completed_at) done++
    else open++
  }
  const total = done + open
  return { score: total > 0 ? clamp01(done / total) : 0, done, total }
}

export function hasDeadlinePace(goal: Goal): boolean {
  return !!goal.target_date && (goal.metric_kind === 'latest' || goal.metric_kind === 'milestone' || goal.metric_kind === 'total')
}

// A milestone keeps its best reading. A dated latest-value subgoal can be maintained past its deadline.
export function carriesReading(goal: Goal): boolean {
  return goal.metric_kind === 'milestone' || (goal.metric_kind === 'latest' && !!goal.parent_id && goal.counts_towards_parent)
}

export function nextReading(goal: Goal, previous: number | undefined, value: number): number {
  if (previous === undefined || goal.metric_kind !== 'milestone') return value
  return (goal.metric_target ?? 0) < (goal.metric_start ?? 0) ? Math.min(previous, value) : Math.max(previous, value)
}

export function subgoalPeriod(parent: Goal, child: Goal, period: GoalPeriod): GoalPeriod {
  return !parent.target_date && (child.target_date || carriesReading(child)) ? 'whole' : period
}

/** Score a manual metric goal. */
export function scoreMetricForGoal(
  goal: Goal,
  entries: readonly GoalMetricEntry[],
  start: string,
  end: string,
  record?: GoalEvalContext['record'],
): Pick<GoalItemScore, 'score' | 'detail' | 'average'> {
  const unit = goal.metric_unit ? ` ${goal.metric_unit}` : ''
  const display = (value: number) => goal.metric_measure_id?.startsWith('stat:') ? metricDisplay(goal, value) : goal.metric_unit === DURATION_UNIT ? formatMinutes(value) : `${value}${unit}`
  const live = entries
    .filter((e) => !e.deleted_at && e.goal_id === goal.id && e.date && e.date >= start && e.date <= end)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.created_at - b.created_at)

  const mStart = goal.metric_start ?? 0
  const mTarget = goal.metric_target ?? 0

  if (goal.metric_kind === 'total') {
    const denom = mTarget - mStart
    const scoreOf = (value: number) => denom === 0 ? (value >= mTarget ? 1 : 0) : clamp01((value - mStart) / denom)
    let sum = 0
    for (const e of live) {
      // A counted measure's set value starts the sum again (measures D2).
      sum = e.mode === 'set' ? e.value : sum + e.value
      record?.(goal.id, e.date!, scoreOf(sum))
    }
    return { score: scoreOf(sum), detail: `${display(sum)} / ${display(mTarget)}` }
  }

  if (goal.metric_kind === 'latest' || goal.metric_kind === 'milestone') {
    if (live.length === 0) return { score: 0, detail: `– / ${display(mTarget)}` }
    const latest = live.reduce((v, e) => nextReading(goal, v, e.value), live[0].value)
    const denom = mTarget - mStart
    const score = denom === 0 ? (latest === mTarget ? 1 : 0) : clamp01((latest - mStart) / denom)
    return { score, detail: `${display(latest)} → ${display(mTarget)}` }
  }

  return { score: 0, detail: '' }
}

/** A goal's value in its unit: durations as hours and minutes. */
export function metricDisplay(goal: Pick<Goal, 'metric_unit'>, value: number): string {
  const unit = goal.metric_unit ? ` ${goal.metric_unit}` : ''
  return goal.metric_unit === DURATION_UNIT ? formatMinutes(Math.round(value)) : `${Number(value.toFixed(2))}${unit}`
}

/** Score an Average goal (goal-average-metric D2) over its window, a calendar period or a parent's window. */
export function scoreAverageForGoal(
  goal: Goal,
  ctx: Pick<GoalEvalContext, 'entries' | 'tasks' | 'allTasks' | 'habitOpts' | 'effects' | 'record'>,
  today: string,
  period: { start: string; end: string } | undefined,
  within: { start: string; end: string } | undefined,
): Pick<GoalItemScore, 'score' | 'detail' | 'average'> {
  const s = averageSettings(goal)!
  const source = averageSource(goal, s, { ...ctx, tasks: ctx.allTasks ?? ctx.tasks }, today)
  const target = metricDisplay(goal, s.target)
  if (!source) return { score: 0, detail: `– / ${target}`, average: { count: 0, detail: `– / ${target}`, group: s.group } }
  const result = averageOf(s, source.values, { today, goalStart: goal.start_date, goalEnd: goal.target_date, weekStart: ctx.habitOpts?.weekStart, period, within }, source.repeats)
  if (ctx.record) for (const b of result.buckets) if (b.rolling !== null) ctx.record(goal.id, s.group === 'day' ? b.end : addDaysISO(b.end, 1), averageScore(s, b.rolling))
  // "87.5 / 100 pages": the unit once, on the target (spec: The Average goal's page).
  const valueText = result.value === null ? '–' : goal.metric_unit === DURATION_UNIT ? metricDisplay(goal, result.value) : String(Number(result.value.toFixed(2)))
  const detail = `${valueText} / ${target}`
  return { score: result.score, detail, average: { count: result.count, detail, group: s.group, result } }
}

export function successPercent(goal: Goal): number | null {
  const value = goal.success_percent
  return !goal.metric_kind && value != null && value >= 1 && value <= 100 ? value : null
}

export function evaluateGoal(
  goal: Goal,
  ctx: GoalEvalContext,
  period: GoalPeriod = 'whole',
  today: string = new Date().toISOString().slice(0, 10),
  visited: Set<string> = new Set(),
  within?: { start: string; end: string },
  relationships = ctx.relationships ?? goalRelationships(ctx.goals, ctx.links),
  cache = new Map<string, GoalEvaluation>(),
): GoalEvaluation {
  const key = JSON.stringify([goal.id, period, within?.start, within?.end])
  const cached = cache.get(key)
  if (cached) return cached
  const dates = goal.metric_kind && !goal.start_date ? { ...goal, start_date: metricStartDate(goal, ctx.entries, today) } : goal
  let { start, end } = periodWindow(dates, period, today)
  // A window on a goal measured by linked items: the last 7×N days up to today, within its dates (goal-live-progress D3).
  const windowed = !goal.metric_kind && goal.metric_window_weeks > 0 && period === 'whole'
  if (windowed) {
    // An ended goal's window closes at its deadline, never after it, nor after its parent's.
    let anchor = end < today ? end : today
    if (within && within.end < anchor) anchor = within.end
    const first = addDaysISO(anchor, 1 - 7 * Math.floor(goal.metric_window_weeks))
    if (first > start) start = first
    end = anchor
  }
  if (within) {
    if (within.start > start) start = within.start
    if (within.end < end) end = within.end
  }
  // An empty intersection stays empty (it ends the day before it starts), so no day outside both is scored.
  if (end < start) end = addDaysISO(start, -1)
  const averaging = isAverageGoal(goal)
  // The axis can be a single week, but a dated measurement still has its original deadline.
  const pace = hasDeadlinePace(goal) ? periodWindow(dates, 'whole', today) : { start, end }
  const totalDays = Math.max(1, daysBetween(pace.start, pace.end))
  const elapsed = daysBetween(pace.start, today)
  const threshold = successPercent(goal)
  // An Average goal is achieving or behind, not on a pace (D5).
  const expectedPace = threshold !== null ? threshold / 100 : averaging ? 1
    : today < pace.start ? 0 : today >= pace.end ? 1 : clamp01(elapsed / totalDays)

  if (visited.has(goal.id)) {
    return { progress: 0, expectedPace, onPace: true, windowStart: start, windowEnd: end, items: [] }
  }
  const nextVisited = new Set(visited)
  nextVisited.add(goal.id)

  const items: GoalItemScore[] = []
  const rowsOf = habitRowsOf(ctx.tasks)
  const myLinks = ctx.links.filter((l) => !l.deleted_at && l.goal_id === goal.id)

  let direct = ctx.directTasks
  for (const link of myLinks) {
    const weight = link.weight > 0 ? link.weight : 1
    if (link.target_kind === 'habit') {
      const series = ctx.tasks.find((t) => t.id === link.target_id && !t.deleted_at)
      if (!series) continue
      const r = scoreHabitForGoal(series, rowsOf(series), start, end, today, ctx.habitOpts, ctx.record?.bind(null, link.id))
      items.push({ id: link.id, kind: 'habit', target: link.target_id, label: series.title, score: r.score, weight, detail: `${r.kept}/${r.total}` })
    } else if (link.target_kind === 'task') {
      direct ??= goalTasks(ctx.allTasks ?? ctx.tasks)
      const task = direct.get(link.target_id)
      if (!task) continue
      const score = task.completed_at ? 1 : 0
      items.push({ id: link.id, kind: 'task', target: link.target_id, label: task.title, score, weight, detail: `${score}/1` })
    } else if (link.target_kind === 'project') {
      const proj = ctx.projects.find((p) => p.id === link.target_id && !p.deleted_at)
      if (!proj) continue
      // With its sub-projects, at every depth (goal-plan-linked-items).
      const tree = projectSubtree(proj.id, ctx.projects)
      tree.add(proj.id)
      const r = scoreTasksForGoal(ctx.tasks, (t) => !!t.project_id && tree.has(t.project_id))
      items.push({ id: link.id, kind: 'project', target: link.target_id, label: proj.name, score: r.score, weight, detail: `${r.done}/${r.total}` })
    } else if (link.target_kind === 'label') {
      const lbl = ctx.labels.find((l) => l.id === link.target_id && !l.deleted_at)
      if (!lbl) continue
      const r = scoreTasksForGoal(ctx.tasks, (t) => t.labels.includes(lbl.id))
      items.push({ id: link.id, kind: 'label', target: link.target_id, label: lbl.name, score: r.score, weight, detail: `${r.done}/${r.total}` })
    }
  }

  const carry = carriesReading(goal) || (goal.metric_kind === 'latest' && relationships.contributing.has(goal.id))
  if (averaging) {
    // The calendar period itself: averageOf clamps it to the goal's dates and a parent's window.
    const r = scoreAverageForGoal(goal, ctx, today, period === 'whole' ? undefined : calendarWindow(period, today), within)
    items.push({ id: `${goal.id}:metric`, kind: 'metric', label: goal.metric_unit || 'Metric', ...r, weight: 1 })
  } else if (goal.metric_kind) {
    // A parent's window bounds every kind, carried readings too (D3); deadline pace keeps the goal's own dates.
    const r = carry
      ? scoreMetricForGoal(goal, ctx.entries, within && within.start > (goal.start_date ?? '') ? within.start : goal.start_date ?? '', within && within.end < today ? within.end : today, ctx.record)
      : scoreMetricForGoal(goal, ctx.entries, within && within.start > pace.start ? within.start : pace.start, end < pace.end ? end : pace.end, ctx.record)
    items.push({ id: `${goal.id}:metric`, kind: 'metric', label: goal.metric_unit || 'Metric', ...r, weight: 1 })
  }

  const children = relationships.children.get(goal.id)
  for (const child of children ? ctx.goals : []) {
    const edge = children?.get(child.id)
    if (!edge?.contributes) continue
    const shared = (relationships.parents.get(child.id)?.length ?? 0) > 1
    const scope = windowed || within || ((!edge.legacy || shared) && goal.target_date) ? { start, end } : undefined
    const ev = evaluateGoal(child, ctx, subgoalPeriod(goal, child, period), today, nextVisited, scope, relationships, cache)
    const target = successPercent(child) ?? 100
    const score = clamp01(ev.progress * 100 / target)
    items.push({ id: child.id, kind: 'subgoal', label: child.title, score, childProgress: ev.progress, average: ev.items.length === 1 && ev.items[0].kind === 'metric' ? ev.items[0].average : undefined, weight: edge.weight, detail: `${Math.round(ev.progress * 100)}%` })
  }

  let progress = 0
  if (items.length === 0) {
    progress = goal.done_at > 0 ? 1 : 0
  } else {
    const wSum = items.reduce((a, x) => a + x.weight, 0)
    progress = wSum > 0 ? clamp01(items.reduce((a, x) => a + x.score * x.weight, 0) / wSum) : 0
  }

  // An Average goal alone is on pace exactly when it is achieving (D5), with no score tolerance.
  const alone = averaging && items.length === 1 ? items[0].average?.result : undefined
  const onPace = goal.done_at > 0 || (alone ? alone.achieving : progress >= expectedPace - (threshold === null ? 0.001 : Number.EPSILON))

  const result = { progress, expectedPace, onPace, windowStart: start, windowEnd: end, items, carry }
  cache.set(key, result)
  return result
}
