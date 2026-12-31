// Habits (OpenSpec change habits, design D3): streaks and the month history of a
// recurring task, derived on the device from the series row and its occurrence
// records. Nothing here is stored or sent; the functions are pure, so two devices
// holding the same rows compute the same answer. Pinned by habits.vectors.json,
// which the server's port internal/habits runs too (habits-assistant D1).
//
// Dates are floating YYYY-MM-DD strings and all arithmetic runs on day numbers
// (Date.UTC), never on local `Date` values, so time zones and daylight saving
// changes cannot shift a day.
import { monthlyInPhase, parseRule, weeklyInPhase, type Rule } from './recurrence'
import { lineageOf, pieceEnd } from './lineage'
import { isRecordOf, recordDate } from './recurring'
import type { HabitTally, Task, UserPrefs } from './types'
import type { TaskChange } from './taskDelta'
import { t } from './i18n'
import { currentDayStart, daysInMonth, hhmmOfMinutes, isZoned, localDueOf } from './dates'

export type DayState = 'blank' | 'done' | 'tiny' | 'partial' | 'skipped' | 'failed' | 'slipped' | 'missed' | 'rest' | 'pending' | 'upcoming'

/** Habit mode (habit-avoidance D1): '' (build, default) or 'avoid'. */
export type HabitMode = '' | 'avoid'

export interface HabitStats {
  /** Consecutive scheduled days with a record, walking back from the day before the current occurrence. */
  current: number
  /** The longest such run in the series' history. */
  best: number
  /** The current occurrence has no record yet. */
  pending: boolean
  /** The current occurrence is before today: the streak ends unless it is done or skipped. */
  overdue: boolean
  /** Done or tiny days among the last seven scheduled dates before the current occurrence (habits-home D4). */
  kept: number
  /** How many scheduled dates `kept` is counted over: seven, fewer for a young habit. */
  keptOf: number
  /** 0–100: an exponential moving average over the scheduled dates, a miss lowering it a little (D4). */
  strength: number
  /** The two latest scheduled dates before the current occurrence were both missed. */
  atRisk: boolean
  /** The latest scheduled date was kept after two or more missed ones. */
  backOnTrack: boolean
  /** A target habit (habit-targets D1): its period and target; kept is the current period's count of `target`. */
  period?: TargetPeriod
  target?: number
  /** The current period holds the target: the habit rests until the next one. */
  met?: boolean
  /** An amount habit (habit-targets D2): today's summed amount and the day's goal. */
  amount?: number
  goal?: number
}

/** The period of a target habit. */
export type TargetPeriod = 'week' | 'month'

/**
 * What the numbers read besides the rows (habit-targets): the habit's tallies
 * (any list; only the lineage's are used) and the first day of the week, 0 =
 * Sunday … 6 = Saturday (Monday when left out).
 */
export interface HabitOptions {
  tallies?: Iterable<HabitTally>
  weekStart?: number
  zone?: string
  dayStart?: number
  /** Explicit history dates and log requests already use occurrence keys. */
  storedDates?: boolean
}

export interface DayCell {
  /** Original key across midnight; null when no occurrence can land on this day. */
  occurrenceDate?: string | null
  /** Only a saved future record may be cleared from the month view. */
  clearOnly?: boolean
  date: string
  state: DayState
  today: boolean
  /** An amount habit's summed amount of the day, when it has any (habit-targets D3). */
  amount?: number
  /** A habit made of instances: the day's instances done of its times, when partly done (habit-times D6). */
  share?: { done: number; total: number }
}

// ---- the Habits switch (habits-home D1) ----

/** The stored preference: '' not decided, 'on', 'off'; any other value reads as not decided and is kept. */
export type HabitsChoice = 'on' | 'off' | 'undecided'

export function habitsChoice(prefs: Partial<Pick<UserPrefs, 'habits'>> | null | undefined): HabitsChoice {
  const v = prefs?.habits
  return v === 'on' || v === 'off' ? v : 'undecided'
}

/**
 * Whether habits are shown (D1): on when the preference says so, or when it is not
 * decided and the device holds an open habit (an account that already has one keeps
 * everything without a write). Off, and not decided without a habit, show none.
 */
export function habitsEnabled(prefs: Partial<Pick<UserPrefs, 'habits'>> | null | undefined, hasOpenHabit: boolean): boolean {
  const choice = habitsChoice(prefs)
  return choice === 'on' || (choice === 'undecided' && hasOpenHabit)
}

/** An open, live habit series (graduated ones included): what makes a not-decided account on. */
export function isOpenHabit(task: Pick<Task, 'habit' | 'completed_at' | 'deleted_at' | 'series_id'> & { habit_activity?: boolean }): boolean {
  return !!task.habit && !task.habit_activity && !task.completed_at && !task.deleted_at && !task.series_id
}

/** Graduated (habits-home D7): in no list, projection, reminder or Today limit until resumed. */
export function isGraduated(task: Pick<Task, 'habit_graduated_at'>): boolean {
  return task.habit_graduated_at != null
}

/** An avoidance habit (habit-avoidance D1): unlogged scheduled days count as clean, slips are logged explicitly. */
export function isAvoidHabit(task: Pick<Task, 'habit_mode'> | null | undefined): boolean {
  return task?.habit_mode === 'avoid'
}

// ---- day numbers ----

const DAY_MS = 86_400_000

function dayOf(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS)
}

function isoOf(z: number): string {
  return new Date(z * DAY_MS).toISOString().slice(0, 10)
}

function civil(z: number): [number, number, number] {
  const d = new Date(z * DAY_MS)
  return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]
}

/** ISO weekday, 1 = Monday … 7 = Sunday. */
function isoWeekday(z: number): number {
  return ((((z % 7) + 7 + 3) % 7) + 1)
}

// ---- the schedule ----

/**
 * A task the habit's card or row stands for while Habits is on: the habit itself, or one of
 * its occurrence records, such as an entry moved to another day ("scheduled as a task").
 * Lists leave these out so a habit is not shown twice (fork: habit-scheduled-entry).
 */
export function belongsToOpenHabit(task: Task, byId: ReadonlyMap<string, Task>): boolean {
  if (task.habit) return true
  const series = task.series_id ? byId.get(task.series_id) : undefined
  return !!series?.habit && !isGraduated(series)
}

/** True for a rule a habit can be measured against: a calendar rule, not `after completion`. */
export function isCalendarRule(rule: Rule | null | undefined): rule is Rule {
  return !!rule && !rule.afterCompletion
}

/** The calendar rule of a task, or null (no rule, invalid, or completion-relative). */
export function habitRule(task: Pick<Task, 'recurrence'>): Rule | null {
  if (!task.recurrence) return null
  const p = parseRule(task.recurrence)
  return p.ok && isCalendarRule(p.rule) ? p.rule : null
}

/**
 * Whether the rule schedules `date`. Predicate kinds match the date itself;
 * interval kinds are anchored at `dueDate` (the series' current occurrence) and
 * step by the interval in both directions, months clamped to the month's length
 * like the forward calculator.
 */
export function scheduled(rule: Rule, dueDate: string | null, date: string): boolean {
  const z = dayOf(date)
  const [y, m, d] = civil(z)
  if (rule.until && date > rule.until) return false
  // `every 6 months on the last weekday` takes its months from the due date, like an interval.
  if ((rule.kind === 'lastDay' || rule.kind === 'workday' || rule.kind === 'nthWeekday') && (rule.interval ?? 0) > 1 && !(dueDate && monthlyInPhase(rule, dayOf(dueDate), z))) return false
  switch (rule.kind) {
    case 'weekday':
      return (rule.days & (1 << isoWeekday(z))) !== 0
    case 'weekdays':
      // `every 2 weeks on saturday` is anchored at the due date's week, like an interval.
      if (rule.interval > 1 && !dueDate) return false
      return weeklyInPhase(rule, dueDate ? dayOf(dueDate) : z, z)
    case 'monthDay':
      return rule.monthDays.some((day) => d === Math.min(day, daysInMonth(y, m)))
    case 'lastDay':
      return d === daysInMonth(y, m)
    case 'workday': {
      if (isoWeekday(z) > 5) return false
      if (rule.ordinal < 0) {
        // No weekday follows z in its month.
        for (let k = d + 1; k <= daysInMonth(y, m); k++) if (isoWeekday(z + k - d) <= 5) return false
        return true
      }
      let n = 0
      for (let k = 1; k <= d; k++) if (isoWeekday(z - d + k) <= 5) n++
      return n === rule.ordinal
    }
    case 'nthWeekday': {
      if (isoWeekday(z) !== rule.weekday || (rule.month && m !== rule.month)) return false
      if (rule.ordinal < 0) return d + 7 > daysInMonth(y, m)
      return Math.ceil(d / 7) === rule.ordinal
    }
    case 'interval': {
      if (!dueDate) return false
      const a = dayOf(dueDate)
      if (rule.unit === 'day' || rule.unit === 'week') {
        const size = rule.unit === 'week' ? 7 * rule.interval : rule.interval
        return (((z - a) % size) + size) % size === 0
      }
      const [ay, am, ad] = civil(a)
      const months = (y * 12 + m) - (ay * 12 + am)
      const step = rule.unit === 'year' ? 12 * rule.interval : rule.interval
      return months % step === 0 && d === Math.min(ad, daysInMonth(y, m))
    }
  }
}

/**
 * The occurrence records of a series by the date they stand for: done, skipped or
 * open (moved or edited, still to do). A record's date is its occurrence date,
 * even when it was moved to another day (series-exceptions); detached copies made
 * before records carried one are not records.
 */
export function recordsByDate(seriesId: string, tasks: Iterable<Task>, avoid?: boolean): Map<string, RecordMark> {
  const out = new Map<string, RecordMark>()
  for (const task of tasks) {
    if (task.deleted_at || !isRecordOf(seriesId, task)) continue
    out.set(recordDate(task) as string, task.completed_at ? recordOutcome(task, avoid) : 'open')
  }
  return out
}

/** A miss overrides the legacy skip flag. The current mode names it across the whole lineage. */
export function recordOutcome(task: Task, avoid = !!task.slipped): Exclude<RecordMark, 'open' | 'partial'> {
  if (task.failed || task.slipped) return avoid ? 'slipped' : 'failed'
  return task.skipped ? 'skipped' : task.tiny ? 'tiny' : 'done'
}

/**
 * Whether an open habit series' own day already has a done, tiny, partial or skipped record in its
 * lineage, as Today decides it (`stripHabits`): the calendar then draws the record, never the series row too
 * (fork: calendar-habit-record). Built once over `tasks`, asked per series and date.
 */
export function recordedOn(tasks: readonly Task[]): (series: Task, date: string) => boolean {
  const rowsOf = habitRowsOf(tasks)
  const cache = new Map<string, Set<string>>()
  return (series, date) => {
    let days = cache.get(series.id)
    if (!days) {
      days = new Set()
      const rows = rowsOf(series)
      for (const piece of lineageOf(series, rows)) for (const [d, mark] of recordsByDate(piece.task.id, rows)) if (mark !== 'open') days.add(d)
      cache.set(series.id, days)
    }
    return days.has(date)
  }
}

/**
 * A record's mark: done, done as the tiny version (habits-home D5), skipped, slipped
 * (habit-avoidance D1), or open; partial is a day of an amount habit with some of its amount (habit-targets D3).
 */
export type RecordMark = 'done' | 'tiny' | 'partial' | 'skipped' | 'failed' | 'slipped' | 'open'

/** Done, tiny, partial, skipped and failed days; an open record is not (yet) a record of its day. */
const marks = (r: RecordMark | undefined): r is 'done' | 'tiny' | 'partial' | 'skipped' | 'failed' => r === 'done' || r === 'tiny' || r === 'partial' || r === 'skipped' || r === 'failed'
/** A day that breaks the streak: no record, or marked failed (habit-failed D2). A skip is excused. */
const breaks = (r: RecordMark | undefined): boolean => !marks(r) || r === 'failed'
/** A kept day: done, or its tiny version or a partial amount, which count as done everywhere. */
const kept = (r: RecordMark | undefined): boolean => r === 'done' || r === 'tiny' || r === 'partial'

// ---- targets and amounts (habit-targets) ----

/** A target habit's target and period, or null (habit-targets D1). Avoidance habits never use period targets. */
export function habitTarget(task: Pick<Task, 'habit_target' | 'habit_period' | 'habit_mode'>): { target: number; period: TargetPeriod } | null {
  if (isAvoidHabit(task)) return null
  const target = task.habit_target ?? 0
  const period = task.habit_period
  return target > 0 && (period === 'week' || period === 'month') ? { target: Math.min(Math.floor(target), 31), period } : null
}

/** An amount habit's daily goal, 0 for none (habit-targets D2). Avoidance habits never use daily amounts. */
export function habitGoal(task: Pick<Task, 'habit_amount' | 'habit_mode'>): number {
  if (isAvoidHabit(task)) return 0
  const a = task.habit_amount ?? 0
  return a > 0 ? a : 0
}

/** A zoned occurrence belongs to the viewer's logical day. Amounts already use local dates. */
export function habitViewDate(series: Task, date: string, opts?: HabitOptions, due = series.due): string {
  if (opts?.storedDates || !isZoned(due) || habitGoal(series)) return date
  const local = localDueOf({ ...due, date }, opts?.zone)
  return local.time && local.time < hhmmOfMinutes(opts?.dayStart ?? currentDayStart()) ? addDays(local.date, -1) : local.date
}

export function dayKey({ date, occurrenceDate = date }: Pick<DayCell, 'date' | 'occurrenceDate'>): string | null {
  return occurrenceDate
}

/** A measured habit's unit ("pages"), or null for a habit without a measure (habit-measure D1). An amount habit is never measured. */
export function measureUnit(task: Pick<Task, 'habit_measure' | 'habit_amount' | 'habit_unit'>): string | null {
  return task.habit_measure && !habitGoal(task) ? (task.habit_unit ?? '') : null
}

/**
 * Whether the habit has an open check-in on `date` of its own (a goal plan's extra one,
 * fork change goal-plans D2): its day is offered even when the series stands later.
 */
export function openRecordOn(series: Pick<Task, 'id'>, rows: readonly Task[], date: string): boolean {
  return rows.some((r) => r.series_id === series.id && !r.deleted_at && !r.completed_at && (r.occurrence_date ?? r.due?.date) === date)
}

/** The check button's step: the habit's, else 1 (in the first load, for Today's habits). */
export function habitStep(task: Pick<Task, 'habit_step'>): number {
  const s = task.habit_step ?? 1
  return s > 0 ? s : 1
}

export const ACTIVITY_CHECK_IN = 'check-in:activity:'

/** Each tally list indexed once by series, so a habit reads only its own lineage's tallies. */
const talliesBySeries = new WeakMap<object, { size: number; index: Map<string, HabitTally[]> }>()

function seriesTallies(seriesIds: ReadonlySet<string>, tallies: Iterable<HabitTally> | undefined): Iterable<HabitTally> {
  // Only a list can be indexed (it is read again); a list that grew since is indexed afresh.
  if (!Array.isArray(tallies)) return tallies ?? []
  let cached = talliesBySeries.get(tallies)
  if (!cached || cached.size !== tallies.length) {
    const index = new Map<string, HabitTally[]>()
    for (const x of tallies as readonly HabitTally[]) {
      const list = index.get(x.series_id)
      if (list) list.push(x)
      else index.set(x.series_id, [x])
    }
    cached = { size: tallies.length, index }
    talliesBySeries.set(tallies, cached)
  }
  const out: HabitTally[] = []
  for (const id of seriesIds) for (const x of cached.index.get(id) ?? []) out.push(x)
  return out
}

/** Manual tallies add up. Each direct activity contribution backs the same fill (offline-actions D2). */
export function amountsOf(seriesIds: ReadonlySet<string>, tallies: Iterable<HabitTally> | undefined): Map<string, number> {
  const out = new Map<string, number>()
  const fills = new Map<string, number>()
  for (const x of seriesTallies(seriesIds, tallies)) {
    if (x.deleted_at || !x.date || !seriesIds.has(x.series_id) || !(x.count > 0)) continue
    if (x.device.startsWith(ACTIVITY_CHECK_IN)) fills.set(x.date, Math.max(fills.get(x.date) ?? 0, x.count))
    else out.set(x.date, (out.get(x.date) ?? 0) + x.count)
  }
  for (const [date, fill] of fills) out.set(date, (out.get(date) ?? 0) + fill)
  return out
}

/** The first day of the period that holds `date`: the week from `weekStart` (0 = Sunday), or the month. */
export function periodStart(date: string, period: TargetPeriod, weekStart = 1): string {
  if (period === 'month') return date.slice(0, 8) + '01'
  const z = dayOf(date)
  const back = ((isoWeekday(z) % 7) - weekStart + 7) % 7
  return isoOf(z - back)
}

/** The last day of the period that holds `date`. */
export function periodEnd(date: string, period: TargetPeriod, weekStart = 1): string {
  const start = periodStart(date, period, weekStart)
  if (period === 'week') return isoOf(dayOf(start) + 6)
  const [y, m] = start.split('-').map(Number)
  return `${start.slice(0, 8)}${String(daysInMonth(y, m)).padStart(2, '0')}`
}

/** Whether the habit's schedule (one series, or the pieces of a split lineage) has a date. */
type Schedule = (date: string) => boolean

/**
 * What a habit is measured against (series-split D5): its schedule and its records
 * by date. For a split lineage each piece's rule schedules the dates of its own
 * range, the records of every piece count, and an earlier piece that reached its
 * end counts its last occurrence as done (completing it wrote no record). Null when
 * the series has no calendar rule.
 */
function measureOf(series: Task, tasks: Iterable<Task>, opts?: HabitOptions, includeUnscheduled = false): Measure | null {
  const rows = [...tasks]
  // Completion-relative habits still need occurrence keys, but have no calendar statistics.
  const m: Measure | null = scheduleOf(series, rows) ?? (includeUnscheduled && isZoned(series.due) ? {
    sched: (date) => date === series.due?.date, records: recordsByDate(series.id, rows, isAvoidHabit(series)),
    pieceOf: () => series, ids: new Set([series.id]),
  } : null)
  if (!m) return null
  if (m.historyStart) m.historyStart = habitViewDate(m.pieceOf(m.historyStart), m.historyStart, opts)
  if (!opts?.storedDates && !habitGoal(series) && (isZoned(series.due) ||
    rows.some((r) => !r.deleted_at && m.ids.has(r.series_id ?? r.id) && isZoned(r.due)))) {
    const dues = new Map<string, Task['due']>()
    for (const row of rows) {
      if (!row.deleted_at && row.series_id && m.ids.has(row.series_id) && isRecordOf(row.series_id, row)) {
        dues.set(recordDate(row)!, row.due)
      }
    }
    const records = new Map<string, RecordMark>()
    const keys = new Map<string, string>()
    const stored = m.records
    for (const [key, mark] of m.records) {
      const piece = m.pieceOf(key)
      // A moved open entry is cleared alongside the check-in, not its replacement.
      const date = habitViewDate(piece, key, opts, mark === 'open' ? piece.due : dues.get(key))
      // Two occurrences can land on one local day when clocks fall back.
      if (kept(records.get(date)) && (!kept(mark) || keys.get(date)! <= key)) continue
      records.set(date, mark)
      keys.set(date, key)
    }
    m.records = records
    const scheduledOn = m.sched
    // A clock change can skip a viewer day or put two keys on it (offline-actions D3).
    const occurrenceOn = (date: string) => {
      const saved = keys.get(date)
      if (saved) return saved
      let extra: string | null = null
      for (const offset of [0, 1, -1, 2, -2]) {
        const key = addDays(date, offset)
        if (stored.has(key) || habitViewDate(m.pieceOf(key), key, opts) !== date) continue
        if (scheduledOn(key)) return key
        extra ??= key
      }
      return extra
    }
    m.occurrenceOn = occurrenceOn
    m.sched = (date) => {
      const key = occurrenceOn(date)
      return !!key && scheduledOn(key)
    }
  }
  const goal = habitGoal(series)
  if (goal) {
    // A day of an amount habit is done at its goal, partial below it (habit-targets D3).
    const amounts = amountsOf(m.ids, opts?.tallies)
    for (const [d, n] of amounts) {
      const r = m.records.get(d)
      if (r === 'done' || r === 'tiny' || r === 'skipped' || r === 'failed') continue
      m.records.set(d, n >= goal ? 'done' : 'partial')
    }
    m.amounts = amounts
  }
  return m
}

/** The setting belongs to the root even when the schedule keeps only the latest pieces. */
export function historyRoot(series: Task, rows: readonly Task[]): Task | undefined {
  if (!series.split_from) return series
  const byId = new Map(rows.filter((t) => !t.deleted_at && !t.series_id && !t.habit_activity).map((t) => [t.id, t]))
  const seen = new Set<string>()
  let current: Task | undefined = series
  while (current?.split_from) {
    if (seen.has(current.id)) return undefined
    seen.add(current.id)
    current = byId.get(current.split_from.series)
  }
  return current
}

function scheduleOf(series: Task, list: readonly Task[]): Measure | null {
  const rule = habitRule(series)
  if (!rule) return null
  const pieces = lineageOf(series, list, true)
  const historyStart = historyRoot(series, list)?.habit_start_date
  if (pieces.length === 1) {
    const dueDate = series.due?.date ?? null
    return { historyStart, sched: (d) => scheduled(rule, dueDate, d), records: recordsByDate(series.id, list, isAvoidHabit(series)), pieceOf: () => series, ids: new Set([series.id]) }
  }
  const records = new Map<string, RecordMark>()
  const synthetic = new Set<string>()
  const parts = pieces.map((p, i) => {
    const end = pieceEnd(pieces, i)
    const last = p.task.due?.date
    for (const [d, m] of recordsByDate(p.task.id, list, isAvoidHabit(series))) records.set(d, m)
    if (p.task.id !== series.id && p.task.completed_at && last && (!end || last <= end) && !records.has(last)) {
      records.set(last, 'done')
      synthetic.add(last)
    }
    return { task: p.task, rule: habitRule(p.task), due: last ?? null, start: p.start, end }
  })
  const partOf = (d: string) => {
    let part = parts[0]
    for (const p of parts) if (!p.start || p.start <= d) part = p
    return part
  }
  const sched: Schedule = (d) => {
    const part = partOf(d)
    return !!part.rule && (!part.end || d <= part.end) && scheduled(part.rule, part.due, d)
  }
  return { historyStart, sched, records, synthetic, pieceOf: (d) => partOf(d).task, ids: new Set(pieces.map((p) => p.task.id)) }
}

interface Measure {
  historyStart?: string | null
  occurrenceOn?: (date: string) => string | null
  /** Terminal days with no occurrence record to clear. */
  synthetic?: Set<string>
  sched: Schedule
  records: Map<string, RecordMark>
  /** The piece of the lineage whose range holds `date` (the series itself when it was never split). */
  pieceOf: (date: string) => Task
  /** The ids of the lineage's pieces. */
  ids: Set<string>
  /** An amount habit's summed amount per day. */
  amounts?: Map<string, number>
}

/** An explicit start can extend history, never hide a record or the current occurrence. */
function firstDay(dueDate: string, records: Map<string, unknown>, start?: string | null): string {
  let first = start && start < dueDate ? start : dueDate
  for (const d of records.keys()) if (d < first) first = d
  return first
}

/** A record proves its day was scheduled, even when the rule changed since. */
function isScheduled(sched: Schedule, records: Map<string, unknown>, date: string): boolean {
  return records.has(date) || sched(date)
}

/** Scheduled dates before the current occurrence, oldest first. */
function pastSchedule({ sched, records, historyStart }: Measure, dueDate: string): string[] {
  const out: string[] = []
  const end = dayOf(dueDate)
  for (let z = dayOf(firstDay(dueDate, records, historyStart)); z < end; z++) {
    const date = isoOf(z)
    if (isScheduled(sched, records, date)) out.push(date)
  }
  return out
}

/**
 * The rule's scheduled dates per day (habits-home D4): over the 364 days up to its
 * current occurrence, so a daily rule reads 1 and `every mon, wed, fri` 3/7.
 */
export function frequency(rule: Rule, dueDate: string): number {
  const end = dayOf(dueDate)
  let n = 0
  for (let z = end - 363; z <= end; z++) if (scheduled(rule, dueDate, isoOf(z))) n++
  return Math.max(n, 1) / 364
}

/** Strength's smoothing for `f` scheduled dates per day: the half-life of Loop Habit Tracker (D4). */
export function strengthAlpha(f: number): number {
  return 1 - Math.pow(0.5, Math.sqrt(f) / 13)
}

/**
 * Streak and the forgiving measure of a habit (habits-home D4). Null when the task
 * cannot be measured: no calendar rule or no current occurrence. A skipped record
 * keeps the chain without extending it; a scheduled day before the current
 * occurrence without a record ends it; only an explicit failure breaks it on the
 * current occurrence. A tiny day counts as done. A split series is measured over its lineage
 * as one series (series-split D5).
 */
export function habitStats(series: Task, tasks: Iterable<Task>, today: string, opts?: HabitOptions): HabitStats | null {
  const m = measureOf(series, tasks, opts)
  const dueDate = series.due && habitViewDate(series, series.due.date, opts)
  if (!m || !dueDate) return null
  if (isAvoidHabit(series)) return avoidStats(series, m, dueDate, today)
  const target = habitTarget(series)
  if (target) return targetStats(m, dueDate, today, target.target, target.period, opts?.weekStart ?? 1)
  const { records } = m
  const past = pastSchedule(m, dueDate).filter((d) => d <= today || marks(records.get(d)))
  // Best: every maximal run of records, skipped days neither breaking nor counting.
  let best = 0
  let run = 0
  for (const date of past) {
    const r = records.get(date)
    if (breaks(r)) run = 0
    else if (kept(r)) best = Math.max(best, ++run)
  }
  // Current: the run that reaches the day before the current occurrence.
  let current = 0
  for (let i = past.length - 1; i >= 0; i--) {
    const r = records.get(past[i])
    if (breaks(r)) break
    if (kept(r)) current++
  }
  // A past-day edit or concurrent check-in can leave a record on the series' due date.
  const own = records.get(dueDate)
  if (own === 'failed') current = 0
  else if (kept(own)) current++
  best = Math.max(best, current)
  // Kept: the last seven scheduled dates before the current occurrence.
  const last = past.slice(-7)
  const keptN = last.filter((d) => kept(records.get(d))).length
  // Strength: skipped dates leave it as it is; the current day counts once kept.
  const a = strengthAlpha(frequency(habitRule(series)!, dueDate))
  let s = 0
  for (const date of kept(own) ? [...past, dueDate] : past) {
    const r = records.get(date)
    if (r === 'skipped') continue
    s = s * (1 - a) + a * (kept(r) ? 1 : 0)
  }
  const missed = (d: string | undefined) => d !== undefined && breaks(records.get(d))
  const n = past.length
  const atRisk = missed(past[n - 1]) && missed(past[n - 2])
  let gap = 0
  for (let i = n - 2; i >= 0 && missed(past[i]); i--) gap++
  const backOnTrack = n > 0 && kept(records.get(past[n - 1])) && gap >= 2
  const pending = !marks(own) || own === 'partial'
  const goal = habitGoal(series)
  return {
    current, best, pending, overdue: pending && dueDate < today,
    kept: keptN, keptOf: last.length, strength: Math.round(s * 100), atRisk, backOnTrack,
    ...(goal ? { amount: m.amounts?.get(today) ?? 0, goal } : {}),
  }
}

// Advance each of the at most 364 possible frequencies only over unseen steps.
function historicalStrength(rule: Rule, series: Task, opts: HabitOptions, steps: number[]) {
  const due = series.due!.date
  const cache = new Map<number, { n: number; value: number }>()
  let next = '', alpha = 0
  return (date: string) => {
    if (!steps.length) return 0
    if (next <= date && next !== due) {
      next = due
      if (date < due) {
        next = addDays(date, 1)
        for (let i = 1; i <= 400; i++) {
          const day = addDays(date, i)
          if (rule.until && day > rule.until) break
          if (scheduled(rule, due, day)) { next = day; break }
        }
      }
      alpha = strengthAlpha(frequency(rule, habitViewDate(series, next, opts)))
    }
    const p = cache.get(alpha) ?? { n: 0, value: 0 }
    while (p.n < steps.length) p.value = p.value * (1 - alpha) + alpha * steps[p.n++]
    cache.set(alpha, p)
    return Math.round(p.value * 100)
  }
}

/** Walk closed days once. Today's open occurrence still uses habitStats. */
export function eachHabitProgress(series: Task, rows: readonly Task[], opts: HabitOptions, from: string, today: string, strengthNeeded: boolean,
  emit: (date: string, streak: number, strength: number) => void) {
  const m = measureOf(series, rows, opts)
  const rule = habitRule(series)
  if (!m || !rule || !series.due) return
  const due = habitViewDate(series, series.due.date, opts)
  const target = habitTarget(series)
  const avoid = isAvoidHabit(series)
  const f = target ? (target.period === 'week' ? 1 / 7 : 12 / 365) : frequency(rule, due)
  const alpha = strengthAlpha(f)
  let streak = 0, strength = 0, count = 0, skipped = false
  const steps: number[] = []
  const strengthAt = historicalStrength(rule, series, opts, steps)
  const step = (share: number) => {
    streak = share >= 1 ? streak + 1 : 0
    if (target) strength = strength * (1 - alpha) + alpha * share
    else if (strengthNeeded && (share || steps.length)) steps.push(share)
  }
  const first = dayOf(firstDay(due, m.records, m.historyStart))
  let cursor = first
  let closePeriod = false
  for (let z = first, end = dayOf(today); z < end; z++) {
    const date = isoOf(z)
    // A record belongs to its viewer day, but only becomes visible on its stored date.
    while (cursor <= z) {
      const day = isoOf(cursor)
      if (target && closePeriod) {
        if (!skipped && count < target.target) step(count / target.target)
        count = 0
        skipped = false
        closePeriod = false
      }
      const key = m.occurrenceOn ? m.occurrenceOn(day) : day
      if (key && key > date) break
      const mark = m.records.get(day)
      // A clean day counts tomorrow; a visible slip counts immediately.
      if (avoid && cursor === z && mark !== 'slipped') break
      cursor++
      if (target) {
        if (mark === 'skipped') skipped = true
        if (kept(mark) && ++count === target.target) step(1)
        closePeriod = day === periodEnd(day, target.period, opts.weekStart ?? 1)
      } else if (mark !== 'skipped' && isScheduled(m.sched, m.records, day)) {
        if (avoid) step(mark === 'slipped' ? 0 : 1)
        else if (day < due) step(kept(mark) ? 1 : 0)
        else if (day === due && kept(mark)) step(1)
        else if (day === due && mark === 'failed') streak = 0
      }
    }
    if (date >= from) emit(date, streak, target ? Math.round(strength * 100) : strengthAt(date))
  }
}

/**
 * The numbers of a target habit (habit-targets D1): periods instead of scheduled
 * dates. A period is met with `target` done or tiny days; days are never missed;
 * strength adds each period's share of the target; streaks count met periods,
 * the current one once met.
 */
function targetStats(m: Measure, dueDate: string, today: string, target: number, period: TargetPeriod, weekStart: number): HabitStats {
  const count = new Map<string, number>()
  const skips = new Set<string>()
  for (const [d, r] of m.records) {
    if (kept(r)) count.set(periodStart(d, period, weekStart), (count.get(periodStart(d, period, weekStart)) ?? 0) + 1)
    else if (r === 'skipped') skips.add(periodStart(d, period, weekStart))
  }
  const now = periodStart(today, period, weekStart)
  const met = (p: string) => (count.get(p) ?? 0) >= target
  // A past period with a skipped day (Away, GitHub issue 3603) whose target was
  // not met is left out: it neither breaks nor extends the streak, nor moves strength.
  const past: string[] = []
  for (let p = periodStart(firstDay(dueDate < today ? dueDate : today, m.records, m.historyStart), period, weekStart); p < now; p = addDays(periodEnd(p, period, weekStart), 1)) {
    if (met(p) || !skips.has(p)) past.push(p)
  }
  const nowCount = count.get(now) ?? 0
  const nowMet = nowCount >= target
  let best = 0
  let run = 0
  for (const p of past) best = Math.max(best, run = met(p) ? run + 1 : 0)
  let current = 0
  for (let i = past.length - 1; i >= 0 && met(past[i]); i--) current++
  if (nowMet) current++
  best = Math.max(best, current)
  const a = strengthAlpha(period === 'week' ? 1 / 7 : 12 / 365)
  let s = 0
  for (const p of nowMet ? [...past, now] : past) s = s * (1 - a) + a * Math.min((count.get(p) ?? 0) / target, 1)
  const n = past.length
  const missed = (i: number) => i >= 0 && !met(past[i])
  let gap = 0
  for (let i = n - 2; i >= 0 && missed(i); i--) gap++
  const checkedToday = kept(m.records.get(today))
  const daysLeft = dayOf(periodEnd(today, period, weekStart)) - dayOf(today) + (checkedToday ? 0 : 1)
  return {
    current, best, pending: !nowMet && !checkedToday, overdue: false, kept: nowCount, keptOf: target,
    strength: Math.round(s * 100), atRisk: !nowMet && (target - nowCount > daysLeft || (n >= 2 && missed(n - 1) && missed(n - 2))),
    backOnTrack: n > 0 && met(past[n - 1]) && gap >= 2, period, target, met: nowMet,
  }
}

/**
 * Numbers of an avoidance habit (habit-avoidance D2): completed scheduled days
 * before today without a slip or skip count as clean; a slip on today resets
 * current streak to 0 immediately; never pending or overdue.
 */
function avoidStats(series: Task, m: Measure, dueDate: string, today: string): HabitStats {
  const { records } = m
  const past: string[] = []
  for (let z = dayOf(firstDay(dueDate, records, m.historyStart)), end = dayOf(today); z < end; z++) {
    const d = isoOf(z)
    if (isScheduled(m.sched, records, d)) past.push(d)
  }
  const clean = (r: RecordMark | undefined) => r !== 'slipped' && r !== 'skipped'
  let best = 0, run = 0, current = 0, s = 0, gap = 0
  for (const d of past) {
    const r = records.get(d)
    if (r === 'slipped') run = 0
    else if (r !== 'skipped') best = Math.max(best, ++run)
  }
  const slippedToday = records.get(today) === 'slipped'
  if (!slippedToday) for (let i = past.length - 1; i >= 0; i--) {
    const r = records.get(past[i])
    if (r === 'slipped') break
    if (r !== 'skipped') current++
  }
  best = Math.max(best, current)
  const last = past.slice(-7)
  const a = strengthAlpha(frequency(habitRule(series)!, dueDate))
  for (const d of slippedToday ? [...past, today] : past) {
    const r = records.get(d)
    if (r !== 'skipped') s = s * (1 - a) + a * (r === 'slipped' ? 0 : 1)
  }
  const n = past.length
  const slip = (i: number) => i >= 0 && i < n && records.get(past[i]) === 'slipped'
  for (let i = n - 2; i >= 0 && slip(i); i--) gap++
  return {
    current, best, pending: false, overdue: false,
    kept: last.filter((d) => clean(records.get(d))).length, keptOf: last.length,
    strength: Math.round(s * 100),
    atRisk: slippedToday ? slip(n - 1) : slip(n - 1) && slip(n - 2),
    backOnTrack: !slippedToday && n > 0 && clean(records.get(past[n - 1])) && gap >= 2,
  }
}

function addDays(iso: string, n: number): string {
  return isoOf(dayOf(iso) + n)
}

/** Done and tiny days over the habit's lineage (or clean completed days up to `today` for an avoidance habit): "Kept for 94 days" (habits-home D7). */
export function keptDays(series: Task, tasks: Iterable<Task>, opts?: HabitOptions, today?: string): number {
  const m = measureOf(series, tasks, opts)
  if (!m) return 0
  if (isAvoidHabit(series)) {
    const due = series.due && habitViewDate(series, series.due.date, opts)
    if (!due || !today) return 0
    let n = 0
    for (let z = dayOf(firstDay(due, m.records, m.historyStart)), end = dayOf(today); z < end; z++) {
      const d = isoOf(z)
      if (isScheduled(m.sched, m.records, d)) {
        const r = m.records.get(d)
        if (r !== 'slipped' && r !== 'skipped') n++
      }
    }
    return n
  }
  let n = 0
  for (const r of m.records.values()) if (kept(r)) n++
  return n
}

/**
 * Stats of every open, live habit in `tasks`, keyed by series id, computed once per
 * list from the rows it already holds (design D5): records are grouped by series
 * in one pass, so a list does not scan every task per row. A habit of a split
 * lineage reads the whole list (series-split D5).
 */
export function habitStatsMap(tasks: readonly Task[], today: string, opts?: HabitOptions): Map<string, HabitStats> {
  const bySeries = new Map<string, Task[]>()
  const split = new Set<string>()
  for (const task of tasks) {
    if (task.split_from && !task.deleted_at) split.add(task.id).add(task.split_from.series)
    if (!task.series_id) continue
    const list = bySeries.get(task.series_id)
    if (list) list.push(task)
    else bySeries.set(task.series_id, [task])
  }
  const out = new Map<string, HabitStats>()
  for (const tk of tasks) {
    if (!tk.habit || tk.completed_at || tk.deleted_at) continue
    const stats = habitStats(tk, split.has(tk.id) ? tasks : bySeries.get(tk.id) ?? [], today, opts)
    if (stats) out.set(tk.id, stats)
  }
  return out
}

/**
 * The rows each habit's numbers read, from one pass over `tasks` (as habitStatsMap):
 * a series' own records, or the whole list for a piece of a split lineage.
 */
export function habitRowsOf(tasks: readonly Task[]): (series: Task) => readonly Task[] {
  // One index per snapshot: every habit row of a list asks with the same array (project-habit-rows follow-ups).
  let index = rowsIndex.get(tasks)
  if (!index) rowsIndex.set(tasks, (index = buildRowsIndex(tasks)))
  return index
}

const rowsIndex = new WeakMap<readonly Task[], (series: Task) => readonly Task[]>()

function buildRowsIndex(tasks: readonly Task[]): (series: Task) => readonly Task[] {
  const bySeries = new Map<string, Task[]>()
  const split = new Set<string>()
  for (const task of tasks) {
    if (task.split_from && !task.deleted_at) split.add(task.id).add(task.split_from.series)
    if (!task.series_id) continue
    const list = bySeries.get(task.series_id)
    if (list) list.push(task)
    else bySeries.set(task.series_id, [task])
  }
  return (series) => (split.has(series.id) ? tasks : bySeries.get(series.id) ?? [])
}

/** Whether a later piece continues `series` (it was resumed): only the newest piece of a lineage is listed. */
export function continuedIds(tasks: readonly Task[]): Set<string> {
  const out = new Set<string>()
  for (const task of tasks) if (task.split_from && !task.deleted_at) out.add(task.split_from.series)
  return out
}

/** A row a habit's streak reads: a habit, an occurrence record of a series, or part of a split lineage. */
const habitRow = (t: Task | undefined) => !!t && (!!t.habit || !!t.series_id || !!t.split_from || !!t.habit_start_date)

/**
 * habitStatsMap after `changes` (incremental-list-updates D2): the same map when no
 * changed row is one a streak reads; null (worked out in full) otherwise.
 */
export function patchHabitStats(prev: Map<string, HabitStats>, changes: readonly TaskChange[]): Map<string, HabitStats> | null {
  for (const c of changes) if (habitRow(c.before) || habitRow(c.after)) return null
  return prev
}

/** The streak chip's accessible name: "12-day streak", with "at risk" when the day has passed. */
export function streakLabel(stats: HabitStats): string {
  return stats.overdue ? t('{n}-day streak, at risk', { n: stats.current }) : t('{n}-day streak', { n: stats.current })
}

/**
 * The days of one month (`month` 1–12) with their state. Records decide done, tiny
 * and skipped; the current occurrence is pending; a scheduled day before it with no
 * record is missed, a later one upcoming; anything else, and every day before the
 * habit's first record, is blank. A split series shows its lineage.
 */
export function monthGrid(series: Task, tasks: Iterable<Task>, year: number, month: number, today: string, opts?: HabitOptions): DayCell[] {
  const prefix = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-`
  return habitDays(series, tasks, `${prefix}01`, prefix + String(daysInMonth(year, month)).padStart(2, '0'), today, { ...opts, storedDates: true })
}

/** Keep confirmations outside the chart window without enumerating every day since the first log. */
export function confirmedHabitDates(series: Task, tasks: readonly Task[], today: string, opts: HabitOptions) {
  const records = measureOf(series, tasks, opts, true)?.records ?? recordsByDate(series.id, tasks)
  const dates = new Set<string>()
  for (const [date, mark] of records) if (date <= today && mark === 'done') dates.add(date)
  return dates
}

/** The days from `from` to `to` (inclusive) with their state, as in monthGrid: the thread's seven days (habits-home D8). */
export function habitDays(series: Task, tasks: Iterable<Task>, from: string, to: string, today: string, opts?: HabitOptions): DayCell[] {
  const m = measureOf(series, tasks, opts, true)
  const dueDate = series.due && habitViewDate(series, series.due.date, opts)
  const records = m?.records ?? recordsByDate(series.id, tasks, isAvoidHabit(series))
  const first = dueDate ? firstDay(dueDate, records, m?.historyStart) : null
  const avoid = isAvoidHabit(series)
  const target = m && habitTarget(series)
  const out: DayCell[] = []
  for (let z = dayOf(from); z <= dayOf(to); z++) {
    const date = isoOf(z)
    const state = avoid
      ? avoidDayState(m?.sched ?? null, dueDate, first, records, date, today)
      : target
        ? targetDayState(records, first, date, today, target.target, target.period, opts?.weekStart ?? 1)
        : dayState(m, dueDate, first, records, date, today)
    const amount = m?.amounts?.get(date)
    const key = m?.occurrenceOn ? m.occurrenceOn(date) : date
    const clearOnly = date > today && (amount || (records.has(date) && !m?.synthetic?.has(key ?? date)))
    out.push({ date, state, today: date === today, ...(key !== date ? { occurrenceDate: key } : {}), ...(clearOnly ? { clearOnly: true } : {}), ...(amount ? { amount } : {}) })
  }
  return out
}

function avoidDayState(sched: Schedule | null, dueDate: string | null, first: string | null, records: Map<string, RecordMark>, date: string, today: string): DayState {
  const r = records.get(date)
  if (r === 'slipped' || r === 'skipped') return r
  if (!sched || !dueDate || !first) return 'blank'
  if (date < first || !sched(date)) return 'blank'
  return date > today ? 'upcoming' : 'done'
}


/**
 * A target habit's day (habit-targets D1): its record; today pending until the
 * period is met; any other day of its history up to today a rest day, never
 * missed; later days and days before its history blank.
 */
function targetDayState(records: Map<string, RecordMark>, first: string | null, date: string, today: string, target: number, period: TargetPeriod, weekStart: number): DayState {
  const r = records.get(date)
  if (r && r !== 'open') return r
  if (date > today || !first || date < (first < today ? first : today)) return 'blank'
  if (date !== today) return 'rest'
  const start = periodStart(today, period, weekStart)
  let n = 0
  for (const [d, x] of records) if (kept(x) && periodStart(d, period, weekStart) === start) n++
  return n >= target ? 'rest' : 'pending'
}

/**
 * The habits that rest today (habit-rest-everywhere D1): a target habit whose period is
 * met holds no check-in today, so Today's strip, the widgets and the display leave it
 * out until the next period begins, counted from the person's first day of the week.
 * `tasks` must hold the records (completed rows), not only the open ones.
 */
export function restingHabitIds(tasks: readonly Task[], today: string, opts?: HabitOptions): Set<string> {
  const out = new Set<string>()
  let rowsOf: ((series: Task) => readonly Task[]) | null = null
  for (const x of tasks) {
    if (!x.habit || x.completed_at || x.deleted_at || !habitTarget(x)) continue
    rowsOf ??= habitRowsOf(tasks)
    if (habitDays(x, rowsOf(x), today, today, today, opts)[0]?.state === 'rest') out.add(x.id)
  }
  return out
}

/** The thread's days: the seven days ending on `today`. */
export function threadDays(series: Task, tasks: Iterable<Task>, today: string, opts?: HabitOptions): DayCell[] {
  return habitDays(series, tasks, isoOf(dayOf(today) - 6), today, today, opts)
}

/**
 * How a day reads on screen (overdue-habit-past-days): an overdue habit's open days
 * before today read as missed, as any past day without a record does, and today,
 * which lies after its own day, reads as due, the check-in's. Only the drawing, the
 * name and the day's count change; the day's state, and so the numbers, stay.
 */
export function shownState(cell: Pick<DayCell, 'date' | 'state'>, today: string): DayState {
  if ((cell.state === 'pending' || cell.state === 'upcoming') && cell.date < today) return 'missed'
  return cell.state === 'upcoming' && cell.date === today ? 'pending' : cell.state
}

/**
 * Whether a day can be set to Done, Tiny, Skipped or Cleared (habits-home D6): a
 * scheduled day of the habit's history before its current occurrence, up to the
 * logical today. Later days and days before its first scheduled date cannot.
 * A times-per-week or per-month habit (`target`) logs today and any earlier day,
 * whatever it shows (fork: target-habit-log, upstream #2648): every day is offered. An
 * overdue habit's own day and the scheduled days after it are over too: they can
 * be set until yesterday (overdue-habit-past-days), today stays the check-in's.
 */
export function editableDay(cell: Pick<DayCell, 'date' | 'state'>, today: string, target = false): boolean {
  if (target) return cell.date <= today
  if ((cell.state === 'pending' || cell.state === 'upcoming') && cell.date < today) return true
  return cell.date <= today && (cell.state === 'done' || cell.state === 'tiny' || cell.state === 'partial' || cell.state === 'skipped' || cell.state === 'failed' || cell.state === 'slipped' || cell.state === 'missed' || cell.state === 'rest')
}

/** The piece of the habit's lineage a record of `date` belongs to (the series when it was never split). */
export function pieceFor(series: Task, tasks: Iterable<Task>, date: string): Task {
  return scheduleOf(series, [...tasks])?.pieceOf(date) ?? series
}

function dayState(m: Measure | null, seriesDue: string | null, first: string | null, records: Map<string, RecordMark>, date: string, today: string): DayState {
  // A series left on a missed day stands on today: the days since are missed, today is due if
  // scheduled, never "upcoming" (fork: habit-overdue-today). A check-in then records today (planLog).
  const overdue = !!seriesDue && seriesDue < today
  const dueDate = overdue ? today : seriesDue
  const r = records.get(date)
  // An open record is pending until it is done or skipped, missed once the series is past it.
  if (r === 'open') return dueDate && date <= today && date < dueDate ? 'missed' : 'pending'
  if (r) return r
  if (!m || !dueDate || !first) return 'blank'
  if (overdue && date < today && records.size === 0 && !m.historyStart) return 'blank'
  if (date === dueDate && !overdue) return 'pending'
  if (date < first || !m.sched(date)) return 'blank'
  if (date === dueDate) return 'pending'
  return date <= today && date < dueDate ? 'missed' : 'upcoming'
}
