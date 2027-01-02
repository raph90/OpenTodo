// A goal's progress chart against its target line (fork: goal-target-line): pure
// chart data for GoalPage's GoalChart. Kept out of goals.ts, which the eager Today
// trackers load, so it only ships in the lazy Goals page chunk.
import { addDaysISO, daysBetweenISO as daysBetween } from './dates'
import { calendarWindow, carriesReading, hasDeadlinePace, metricStartDate, nextReading, successPercent, type GoalEvaluation, type GoalPeriod } from './goals'
import { averageSettings, type AverageResult } from './goalAverage'
import type { GoalItemScore } from './goals'
import type { Goal, GoalMetricEntry } from './types'

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0)

export interface GoalChartPoint {
  date: string
  value: number
}

export interface GoalChart {
  /** The x axis, inclusive calendar dates. */
  start: string
  end: string
  /** Today, when it falls inside the axis (the "today" marker). */
  today: string | null
  /** A metric goal is drawn in its unit; any other goal in percent (0..100). */
  percent: boolean
  milestone: boolean
  mean: number | null
  unit: string
  yMin: number
  yMax: number
  ticks: number[]
  /** The on-pace line: what the goal needs to track against (two points, or none). */
  target: GoalChartPoint[]
  /** The line is level at the target (no target date, or a running average): there is no pace, only the target. */
  level: boolean
  /** The target's value and date for the label at the right edge. */
  targetValue: number | null
  targetDate: string | null
  /** Real data only: metric entries (latest values, running sum, individual logs), or progress now. */
  actual: GoalChartPoint[]
  /** An Average goal's own day or week numbers, drawn as points under its rolling line (goal-average-metric D5). */
  buckets?: GoalChartPoint[]
  /** A stat's band boundaries, drawn as faint stripes behind the line (stats D4). */
  bands?: readonly number[]
  status: {
    now: number | null
    pace: number | null
    /** now - pace, signed in the unit. */
    delta: number | null
    state: 'empty' | 'on' | 'ahead' | 'behind' | 'reached'
  }
}

/** A round step giving about `count` intervals over `span`. */
function niceStep(span: number, count = 4): number {
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const f = raw / mag
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag
}

const tidy = (n: number) => Number(n.toPrecision(12))

function niceAxis(lo: number, hi: number): { yMin: number; yMax: number; ticks: number[] } {
  if (!(hi > lo)) {
    const pad = lo === 0 ? 1 : Math.abs(lo) * 0.1
    lo -= pad
    hi += pad
  }
  const step = niceStep(hi - lo)
  const yMin = tidy(Math.floor(lo / step) * step)
  const yMax = tidy(Math.ceil(hi / step) * step)
  const ticks: number[] = []
  for (let v = yMin; v <= yMax + step / 2; v += step) ticks.push(tidy(v))
  return { yMin, yMax: ticks[ticks.length - 1], ticks }
}

/**
 * An Average goal's axis (fork: goal-average-bounds): from the lowest recorded value less 20% to the
 * highest plus 20%, widened only to keep the target in view; ticks at a nice step inside it.
 */
export function recordedAxis(recorded: readonly number[], target: number): { yMin: number; yMax: number; ticks: number[] } {
  // With nothing recorded, exactly zero to the target.
  const [lo0, hi0] = recorded.length ? [Math.min(...recorded), Math.max(...recorded)] : [0, 0]
  let lo = recorded.length ? Math.min(lo0 - Math.abs(lo0) * 0.2, target) : Math.min(0, target)
  let hi = recorded.length ? Math.max(hi0 + Math.abs(hi0) * 0.2, target) : Math.max(0, target)
  if (!(hi > lo)) { lo -= 1; hi += 1 }
  lo = tidy(lo)
  hi = tidy(hi)
  const step = niceStep(hi - lo)
  const ticks: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) ticks.push(tidy(v))
  return { yMin: lo, yMax: hi, ticks }
}

/** The value of a two-point line on `date`, held level outside its ends. */
function lineAt(line: readonly GoalChartPoint[], date: string): number | null {
  if (line.length === 0) return null
  const [a, b] = [line[0], line[line.length - 1]]
  const span = daysBetween(a.date, b.date)
  // A one-day line is due at its end value on that day.
  if (span <= 0) return b.value
  if (date <= a.date) return a.value
  if (date >= b.date) return b.value
  return a.value + ((b.value - a.value) * daysBetween(a.date, date)) / span
}

/**
 * Chart data for a goal's page: the axis from the goal's (or period's) start to
 * its target date, a dashed on-pace line, the real data as points, and a status
 * comparing now with the pace. `ev` is the goal's evaluation for the period shown.
 */
export function goalChart(
  goal: Goal,
  entries: readonly GoalMetricEntry[],
  ev: Pick<GoalEvaluation, 'progress' | 'windowStart' | 'windowEnd' | 'history' | 'carry'> & { items?: GoalItemScore[] },
  today: string,
  period: GoalPeriod = 'whole',
): GoalChart {
  const settings = averageSettings(goal)
  const result = ev.items?.find((i) => i.kind === 'metric')?.average?.result
  if (settings && result) return averageChart(goal, settings.target, result, today, period === 'whole' ? null : calendarWindow(period, today))
  // The axis covers the calendar period. Progress and pace use only the goal's active dates.
  const axisDates = period === 'whole' ? null : calendarWindow(period, today)
  const carry = ev.carry ?? carriesReading(goal)
  const overlaps = !axisDates || (ev.windowStart <= axisDates.end && (carry || !goal.target_date || goal.target_date >= axisDates.start))
  const start = ev.windowStart
  const dated = !!goal.target_date
  const threshold = successPercent(goal)
  const daily = goal.metric_kind === 'daily_rating'
  const average = daily || goal.metric_kind === 'running_average' || goal.metric_kind === 'average'
  const metric = carry || goal.metric_kind === 'latest' || goal.metric_kind === 'total' || average
  const firstDate = carry || hasDeadlinePace(goal) ? goal.start_date ?? '' : start
  const lastDate = carry ? today : !dated && !axisDates && goal.metric_kind !== 'average' && !daily ? null : ev.windowEnd
  const live = metric && overlaps
    ? entries
      .filter((e) => !e.deleted_at && e.goal_id === goal.id && e.date && e.date >= firstDate && (!lastDate || e.date <= lastDate))
      .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.created_at - b.created_at)
    : []

  // Without a target date the axis runs to today or the last entry, at least a week wide.
  let end = ev.windowEnd
  if (!dated && !axisDates) {
    const last = live.length ? live[live.length - 1].date! : start
    for (const d of [today, last, addDaysISO(start, 6)]) if (d > end) end = d
  }
  // The target stays on the deadline even when later readings extend the plot.
  const lastReading = carry ? live.at(-1)?.date : null
  const bounds = axisDates ?? {
    start: carry && !goal.start_date && live.length ? live[0].date! : start,
    end: lastReading && lastReading > end ? lastReading : end,
  }
  const inWindow = today >= bounds.start && today <= bounds.end ? today : null
  const now = today < end ? (today < start ? start : today) : end

  const actual: GoalChartPoint[] = []
  const target: GoalChartPoint[] = []
  let higherIsBetter = true
  let finalTarget: number | null = null
  let reading: number | undefined

  if (metric && overlaps) {
    const mStart = daily ? 0 : goal.metric_start ?? 0
    const mTarget = daily ? 10 : goal.metric_target
    const kind = goal.metric_kind
    if (kind === 'latest' || kind === 'milestone') {
      for (const e of live) {
        reading = nextReading(goal, reading, e.value)
        if (e.date! < bounds.start) continue
        const prev = actual[actual.length - 1]
        if (prev && prev.date === e.date) prev.value = reading
        else actual.push({ date: e.date!, value: reading })
      }
    } else if (kind === 'total') {
      let sum = 0
      if (live.length) actual.push({ date: start, value: 0 })
      for (const e of live) {
        // A counted measure's set value starts the sum again, as the scorer does (measures D2).
        sum = e.mode === 'set' ? e.value : sum + e.value
        if (e.date! < start) {
          actual[0].value = sum
          continue
        }
        const prev = actual[actual.length - 1]
        if (prev && prev.date === e.date) prev.value = sum
        else actual.push({ date: e.date!, value: sum })
      }
    } else {
      for (const e of live) actual.push({ date: e.date!, value: e.value })
    }

    if (mTarget !== null) {
      finalTarget = mTarget
      if (kind === 'running_average') higherIsBetter = goal.metric_direction !== 'below'
      else higherIsBetter = mTarget >= mStart
      if (carry && dated && goal.target_date! < bounds.start) {
        target.push({ date: bounds.start, value: mTarget }, { date: bounds.end, value: mTarget })
      } else if (average || !dated) {
        target.push({ date: start, value: mTarget }, { date: dated ? end : bounds.end, value: mTarget })
      } else {
        // The goal's own line from start to target, cut to the period shown.
        const whole = [{ date: metricStartDate(goal, entries, today), value: mStart }, { date: goal.target_date!, value: mTarget }]
        target.push({ date: start, value: lineAt(whole, start)! }, { date: end, value: lineAt(whole, end)! })
      }
    }
  } else if (overlaps) {
    const pct = Math.round(clamp01(ev.progress) * 1000) / 10
    if (ev.history) actual.push(...ev.history)
    else {
      if (now > start) actual.push({ date: start, value: 0 })
      actual.push({ date: now, value: pct })
    }
    finalTarget = threshold ?? 100
    if (threshold !== null) target.push({ date: start, value: threshold }, { date: dated ? end : bounds.end, value: threshold })
    else if (dated) target.push({ date: start, value: 0 }, { date: end, value: 100 })
    else target.push({ date: start, value: 100 }, { date: bounds.end, value: 100 })
  }

  const axis = metric
    ? (() => {
      if (daily) return niceAxis(0, 10)
      const vals = [...actual.map((p) => p.value), ...target.map((p) => p.value)]
      if (goal.metric_start !== null && goal.metric_kind !== 'running_average') vals.push(goal.metric_start)
      return vals.length ? niceAxis(Math.min(...vals), Math.max(...vals)) : niceAxis(0, 1)
    })()
    : { yMin: 0, yMax: 100, ticks: [0, 25, 50, 75, 100] }

  const level = target.length === 2 && target[0].value === target[1].value
  const last = actual[actual.length - 1]
  const mean = average && actual.length
    ? actual.reduce((sum, p) => sum + p.value, 0) / actual.length : null
  const nowValue = mean ?? reading ?? last?.value ?? null
  const pace = lineAt(target, now)
  let state: GoalChart['status']['state'] = 'empty'
  let delta: number | null = null
  if (nowValue !== null && pace !== null) {
    delta = nowValue - pace
    const better = (d: number) => (higherIsBetter ? d : -d)
    const eps = metric ? Math.abs((finalTarget ?? 0) - (goal.metric_kind === 'running_average' ? 0 : goal.metric_start ?? 0)) * 0.01 : 0.5
    if (threshold !== null) state = ev.progress + Number.EPSILON >= threshold / 100 ? 'reached' : goal.done_at > 0 ? 'on' : 'behind'
    else if (finalTarget !== null && better(nowValue - finalTarget) >= 0 && goal.metric_kind !== 'running_average') state = 'reached'
    // A finished goal is on pace, as the page's Pace card says (`onPace` in goals.ts).
    else if (goal.done_at > 0) state = 'on'
    else if (Math.abs(delta) <= eps || (level && better(delta) > 0)) state = 'on'
    else state = better(delta) > 0 ? 'ahead' : 'behind'
  } else if (nowValue !== null) {
    state = 'on'
  }

  return {
    ...bounds,
    mean,
    today: inWindow,
    percent: !metric,
    milestone: goal.metric_kind === 'milestone',
    unit: metric ? goal.metric_unit : '%',
    ...axis,
    target,
    level,
    targetValue: target.length ? target[target.length - 1].value : null,
    targetDate: dated && overlaps && threshold === null ? (carry && goal.target_date! < end ? goal.target_date : end) : null,
    actual,
    status: { now: nowValue, pace, delta, state },
  }
}

/** An Average goal's chart (D5): the rolling value at the end of each counted day or week, each one's own number as a point, and a level target. */
function averageChart(goal: Goal, targetValue: number, r: AverageResult, today: string, axisDates: { start: string; end: string } | null): GoalChart {
  const counted = r.buckets.filter((b) => b.value !== null)
  const actual = counted.map((b) => ({ date: b.end, value: b.rolling! }))
  const buckets = counted.map((b) => ({ date: b.end, value: b.value! }))
  const first = r.buckets[0]?.start ?? r.from
  const lastDay = r.buckets.at(-1)?.end ?? r.to
  const bounds = axisDates ?? { start: first, end: lastDay > addDaysISO(first, 6) ? lastDay : addDaysISO(first, 6) }
  const target = [{ date: bounds.start, value: targetValue }, { date: bounds.end, value: targetValue }]
  const axis = recordedAxis([...actual.map((p) => p.value), ...buckets.map((p) => p.value)], targetValue)
  const now = r.value
  return {
    ...bounds,
    mean: now,
    today: today >= bounds.start && today <= bounds.end ? today : null,
    percent: false,
    milestone: false,
    unit: goal.metric_unit,
    ...axis,
    target,
    level: true,
    targetValue,
    targetDate: null,
    actual,
    buckets,
    status: { now, pace: targetValue, delta: now === null ? null : now - targetValue, state: now === null ? 'empty' : r.achieving ? 'on' : 'behind' },
  }
}

/**
 * A measure's chart (measures D6): its value after each reading over the last
 * `days` days (from its first reading, if later) to today, in its unit, with no
 * target. `percent` draws values as 0..100, like a goal's percent chart.
 */
export function measureChart(points: readonly GoalChartPoint[], today: string, days: number, unit: string, percent: boolean): GoalChart {
  const from = addDaysISO(today, -days)
  const shown = points.filter((p) => p.date >= from && p.date <= today)
  // The value carried in from before the window starts the line.
  const before = points.filter((p) => p.date < from).pop()
  const actual = before ? [{ date: from, value: before.value }, ...shown] : [...shown]
  const start = actual[0]?.date ?? from
  const values = actual.map((p) => p.value)
  const axis = values.length ? niceAxis(Math.min(...values), Math.max(...values)) : niceAxis(0, 1)
  const now = actual.length ? actual[actual.length - 1].value : null
  return {
    start: start < today ? start : addDaysISO(today, -1), end: today, today, percent, milestone: false, mean: null, unit,
    ...axis, target: [], level: false, targetValue: null, targetDate: null, actual,
    status: { now, pace: null, delta: null, state: 'empty' },
  }
}

/**
 * A stat's chart (stats D4): its daily levels over the last `days` on a 0 to at least 100
 * axis whose ticks are the band boundaries, with the bands as stripes.
 */
export function statChart(levels: readonly GoalChartPoint[], today: string, days: number, bands: readonly number[], window?: { start: string; end: string }): GoalChart {
  // A page's chosen period (stat-page-periods), to today at most; else the `days` before today.
  const last = window && window.end < today ? window.end : today
  const from = window ? window.start : addDaysISO(today, -days)
  // Whole numbers, as the page shows the level.
  const actual = levels.filter((p) => p.date >= from && p.date <= last).map((p) => ({ date: p.date, value: Math.round(p.value) }))
  const start = window ? from : actual[0]?.date ?? from
  const yMax = actual.reduce((max, p) => Math.max(max, Math.ceil(p.value / 10) * 10), 100)
  return {
    // An earlier period has no today on its axis (no marker, no "Today" in its summary).
    // A chosen period keeps its own start; on its first day the axis runs a day past it, never into the period before.
    start: start < last ? start : window ? start : addDaysISO(last, -1), end: window && start >= last ? addDaysISO(start, 1) : last, today: last === today ? today : null, percent: false, milestone: false, mean: null, unit: '',
    yMin: 0, yMax, ticks: [...new Set([0, ...bands, yMax])], target: [], level: false, targetValue: null, targetDate: null, actual, bands,
    status: { now: actual.at(-1)?.date === last ? actual.at(-1)!.value : null, pace: null, delta: null, state: 'empty' },
  }
}
