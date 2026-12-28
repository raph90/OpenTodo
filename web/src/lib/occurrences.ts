// Projected occurrences of a recurring task (OpenSpec change series-occurrences,
// design D1, D2): the occurrences that would follow the series' current one inside a
// range, derived from the synced series row and its occurrence records and never
// written. One calculator for Plan, Day, Week, Month and Upcoming; the Go port is
// `recurrence.Rule.Occurrences`, pinned to this walk by occurrences.vectors.json.
import { addDaysISO, daysBetweenISO, localDueOf } from './dates'
import { spanOf } from './span'
import { followingOccurrence, type Rule } from './recurrence'
import { pieceRule, seriesBudget, seriesRule } from './recurring'
import { hasInstances } from './habitTimes'
import type { DayInstance, InstanceState } from './habitInstances'
import type { Due, Task } from './types'

/** Projections drawn per series per range at most (planner-view D5's guard, series-occurrences D2). */
export const MAX_PROJECTIONS = 31

/** A future occurrence of a recurring task, derived and read-only. */
export interface Projection {
  id: string
  seriesId: string
  /** The day it falls on in the viewer's zone. */
  date: string
  /** The floating occurrence date it stands for (the series' calendar, series-exceptions). */
  occurrence: string
  time?: string
  title: string
  estimate_minutes: number | null
  priority: number
  position: number
  project_id: string | null
  /** The series has more occurrences in the range than the cap draws ("Showing the next 31 occurrences"). */
  capped?: true
  /** The series repeats after completion: its future dates are hypothetical, Open only (series-exceptions D4). */
  afterCompletion?: true
  /** The series is a habit: Skip reads "Skip this day". */
  habit?: true
  /** Drawn from an earlier day's instance records (#42 C12): it opens, and offers nothing to act on. */
  recorded?: true
  /**
   * A span series' occurrence (multi-day-tasks D6): its first day, `date` being its
   * last; the series' current length ending on the projected date.
   */
  spanFirst?: string
  /** Set by the views: the viewer may act on it (not a viewer of the project, a calendar rule). */
  actionable?: boolean
  /** One instance of a habit day made of instances (habit-times D6): its set time is its key, `time` where it stands. */
  instance?: { seriesId: string; date: string; time: string; state: InstanceState }
  /** A reminder-only block can move without acquiring a separate check-in. */
  movableReminder?: boolean
  /** The instance is checked in (done or tiny): drawn as a completed block. */
  done?: true
  /** The instance is skipped: drawn struck through. */
  skipped?: true
}

export interface OccurrenceWalk {
  /** Floating occurrence dates of the series inside the range, at most MAX_PROJECTIONS. */
  dates: string[]
  /** True when the cap stopped the walk before the range ended. */
  capped: boolean
}

const NO_EXCEPTIONS: ReadonlySet<string> = new Set()

/**
 * The walk shared with the server: from the current due, each next occurrence as if
 * every one were completed on time (calendar rules) or on its own day (completion-relative
 * rules; today for an overdue first step), counting `taken` occurrences already used
 * (done and open records, series-exceptions D9) so `for N times` stops it, and `until`.
 * A date in `except` is an exception of the series (series-exceptions M4): never
 * listed, and it uses up no occurrence. `local` maps a floating date to the viewer's
 * day it is compared with the range on (identity on the server). `max` is the cap; the
 * Year counts a whole year in one walk with a cap of its days (year-view D7).
 */
export function walkOccurrences(
  rule: Rule, due: string, today: string, taken: number, from: string, to: string,
  local: (date: string) => string = (d) => d, except: ReadonlySet<string> = NO_EXCEPTIONS, max = MAX_PROJECTIONS,
): OccurrenceWalk {
  const dates: string[] = []
  let cur = due
  // The walk reaches `from` first; the guard stops a runaway rule after that.
  const limit = max + 1 + Math.max(0, Math.min(3700, daysBetweenISO(cur, from))) + except.size
  let k = 0
  for (let i = 0; i < limit; i++) {
    const completedOn = rule.afterCompletion ? (i === 0 && cur < today ? today : cur) : today
    const next = followingOccurrence(rule, cur, today, completedOn, taken + k)
    if (next === null || next <= cur) break
    const seen = local(next)
    if (seen > to) break
    cur = next
    if (except.has(next)) continue
    k++
    if (seen >= from) {
      if (dates.length === max) return { dates, capped: true }
      dates.push(next)
    }
  }
  return { dates, capped: false }
}

/**
 * The first occurrence after `due` that is not an exception date, as completing the
 * current one with `taken` occurrences already used does; null when the end
 * condition comes first (series-exceptions M4; Go: recurrence.Rule.NextFree).
 * A completion-relative rule counts from the completion day alone: jumping over a
 * record on that date by another interval would move the due date further ahead
 * every time the task is completed again the same day (#3589), so its next date
 * stands even when a record already holds it.
 */
export function nextFree(rule: Rule, due: string | null, today: string, completedOn: string, taken: number, except: ReadonlySet<string>): string | null {
  let next = followingOccurrence(rule, due, today, completedOn, taken)
  for (let i = 0; next !== null && !rule.afterCompletion && except.has(next); i++) {
    if (i === 3700) return null
    next = followingOccurrence(rule, next, today, today, taken)
  }
  return next
}

/**
 * The projections of one series inside [from, to] (viewer's days): the occurrences
 * after its current one, with the series' time and zone, leaving out its exception
 * dates. `records` are the rows its occurrence records are read from (every task will do).
 */
export function occurrencesInRange(series: Task, records: readonly Task[], today: string, from: string, to: string, zone?: string): { projections: Projection[]; capped: boolean } {
  const rule = seriesRule(series)
  // A graduated habit projects nothing (habits-home D7).
  if (!rule || !series.due || series.habit_graduated_at != null) return { projections: [], capped: false }
  const base = series.due
  const dueOn = (date: string): Due => (base.time ? { date, time: base.time, ...(base.tz ? { tz: base.tz } : {}) } : { date })
  const b = seriesBudget(series, records, base.date, today)
  // A span series (multi-day-tasks D6): an occurrence due after the range still covers it from its first day.
  const span = spanOf(series)
  const reach = span ? addDaysISO(to, span.length - 1) : to
  const walk = walkOccurrences(pieceRule(rule, b), base.date, today, b.taken, from, reach, (d) => localDueOf(dueOn(d), zone).date, b.except)
  const projections = walk.dates.map((date): Projection => {
    const seen = localDueOf(dueOn(date), zone)
    return {
      ...(span ? { spanFirst: addDaysISO(seen.date, 1 - span.length) } : {}),
      id: `proj:${series.id}:${date}`, seriesId: series.id, date: seen.date, occurrence: date, ...(seen.time ? { time: seen.time } : {}),
      title: series.title, estimate_minutes: series.estimate_minutes, priority: series.priority, position: series.position, project_id: series.project_id,
      ...(walk.capped ? { capped: true as const } : {}),
      ...(rule.afterCompletion ? { afterCompletion: true as const } : {}),
      ...(series.habit ? { habit: true as const } : {}),
    }
  })
  return { projections, capped: walk.capped }
}

/** The projections of every series inside [from, to], in series order. */
export function projectedOccurrences(series: readonly Task[], records: readonly Task[], today: string, from: string, to: string, zone?: string): Projection[] {
  return series.flatMap((task) => occurrencesInRange(task, records, today, from, to, zone).projections)
}

/**
 * A habit with two or more reminder times on the calendar (fork: habit-reminder-instances): each
 * of its projections becomes a block at every reminder time, and its own day (the series' block,
 * at its due time) gains blocks at its other times. Their ids carry a `~HHMM` suffix
 * for the set time. The calendar enables dragging today's editable reminder blocks.
 * With `instancesOf`, a habit made of instances (habit-times D6, hasInstances) is drawn from its
 * day's instances instead: a block per instance at its own or moved time on each projected day,
 * its own day and today (kept or not), its own block standing for none of them (the views leave it
 * out, `instanceSeriesIds`); today's are actionable; done ones completed, skipped ones struck through.
 */
export function withReminderInstances(
  projections: readonly Projection[], series: readonly Task[], timesOf: (habit: Task) => readonly string[], from: string, to: string,
  instancesOf?: (habit: Task, date: string) => readonly DayInstance[], today?: string,
  dayStateOf?: (habit: Task, date: string) => Exclude<InstanceState, 'pending'> | null,
  recorded?: (series: Task, date: string) => boolean,
  recordDatesOf?: (series: Task) => readonly string[],
): Projection[] {
  const multi = new Map<string, { s: Task; times: string[]; own: boolean }>()
  for (const s of series) {
    const times = s.habit ? [...new Set(timesOf(s))].sort() : []
    if (times.length >= 2) multi.set(s.id, { s, times, own: !!instancesOf && hasInstances(s, times) })
  }
  if (multi.size === 0) return [...projections]
  const instance = (p: Projection, s: Task, time: string): Projection =>
    ({ ...p, id: `${p.id}~${time.replace(':', '')}`, time, estimate_minutes: s.estimate_minutes ?? null, actionable: false })
  // A day kept or skipped as a whole (its day record, no instance records: Skip this day, an older
  // device) draws every instance in the day's state. A day skipped after some instances were
  // answered draws the rest skipped; those answered keep their own state.
  const listOf = (s: Task, date: string): readonly DayInstance[] => {
    const list = instancesOf!(s, date)
    const whole = dayStateOf?.(s, date)
    if (!whole) return list
    if (!list.some((i) => i.record)) return list.map((i) => ({ ...i, state: whole }))
    return whole === 'skipped' ? list.map((i) => (i.state === 'pending' ? { ...i, state: whole } : i)) : list
  }
  const ofDay = (p: Projection, s: Task, list = listOf(s, p.date)): Projection[] => list.map((i) => ({
    // Today's only, and never where the view already ruled it out (a viewer, a completion-relative series).
    ...instance(p, s, i.time), time: i.at, actionable: p.date === today && p.actionable !== false,
    instance: { seriesId: s.id, date: p.date, time: i.time, state: i.state },
    ...(i.state === 'done' || i.state === 'tiny' ? { done: true as const } : {}),
    ...(i.state === 'skipped' ? { skipped: true as const } : {}),
  }))
  const out: Projection[] = []
  const drawn = new Set<string>()
  for (const p of projections) {
    const m = multi.get(p.seriesId)
    if (m?.own) { out.push(...ofDay(p, m.s)); drawn.add(`${p.seriesId}:${p.date}`) }
    else if (m) for (const time of m.times) out.push(instance(p, m.s, time))
    else out.push(p)
  }
  const inRange = (date: string | undefined): date is string => !!date && date >= from && date <= to
  const dayOf = (s: Task, date: string): Projection =>
    ({ id: `proj:${s.id}:${date}`, seriesId: s.id, date, occurrence: date, title: s.title, estimate_minutes: s.estimate_minutes ?? null, priority: s.priority, position: s.position, project_id: s.project_id ?? null, habit: true })
  for (const { s, times, own } of multi.values()) {
    const due = s.due?.date
    if (!own) {
      // A day with a record draws the record (fork: calendar-habit-record).
      if (inRange(due) && !recorded?.(s, due)) for (const time of times) if (time !== s.due?.time) out.push(instance(dayOf(s, due), s, time))
      continue
    }
    if (inRange(due) && !drawn.has(`${s.id}:${due}`)) { out.push(...ofDay(dayOf(s, due), s)); drawn.add(`${s.id}:${due}`) }
    // Another day with instance records and no day record (some instances answered, the day not kept):
    // its instances as recorded, read-only, where no projection or record draws that day (#42 C12).
    for (const date of recordDatesOf?.(s) ?? []) {
      if (date === today || !inRange(date) || drawn.has(`${s.id}:${date}`) || recorded?.(s, date)) continue
      out.push(...ofDay(dayOf(s, date), s).map((p) => ({ ...p, recorded: true as const })))
      drawn.add(`${s.id}:${date}`)
    }
    // Today kept or acted on stands before the series (now on a later day): still drawn while it has records.
    if (!inRange(today) || drawn.has(`${s.id}:${today}`)) continue
    const list = listOf(s, today)
    if (list.some((i) => i.record || i.state !== 'pending')) out.push(...ofDay(dayOf(s, today), s, list))
  }
  return out
}

/** The habits drawn from their instances (withReminderInstances): their own block is left out of the day. */
export function instanceSeriesIds(projections: readonly Projection[]): Set<string> {
  return new Set(projections.flatMap((p) => (p.instance ? [p.instance.seriesId] : [])))
}

/** A projection's id is `proj:<series>:<floating date>`. */
export const isProjectionId = (id: string): boolean => id.startsWith('proj:')

/** Projections by viewer's day. */
export function projectionsByDate(projections: readonly Projection[]): Map<string, Projection[]> {
  const out = new Map<string, Projection[]>()
  for (const p of projections) {
    const list = out.get(p.date)
    if (list) list.push(p)
    else out.set(p.date, [p])
  }
  return out
}
