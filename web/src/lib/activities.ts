// Activities (OpenSpec change activities): habits logged whenever they happen,
// with no schedule, streak or reminders, and what logging one moves.
import { tallyId, type AmountChange } from './habitAmounts'
import { amountsOf } from './habits'
import { effectiveTallies } from './linkedActivities'
import { formatMeasure } from './measures'
import type { Change } from './ops'
import type { Effect, GoalMetricEntry, HabitTally, Measure, Task } from './types'

type ActivityLike = Pick<Task, 'habit'> & { habit_activity?: boolean }

/**
 * An activity (D1). The one predicate that keeps activities out of every habit
 * view: they all read isOpenHabit, which leaves activities out.
 */
export function isActivity(task: ActivityLike): boolean {
  return !!task.habit && !!task.habit_activity
}

/** A live activity, as the Activities tab and the chip row list them. */
export function isOpenActivity(task: ActivityLike & Pick<Task, 'completed_at' | 'deleted_at' | 'series_id'>): boolean {
  return isActivity(task) && !task.completed_at && !task.deleted_at && !task.series_id
}

/**
 * A live activity a list, picker or search offers: not a one-off (fork change
 * activity-one-off), which still counts in day totals, effects and breakdowns.
 */
export function isListedActivity(task: ActivityLike & Pick<Task, 'completed_at' | 'deleted_at' | 'series_id' | 'habit_one_off'>): boolean {
  return isOpenActivity(task) && !task.habit_one_off
}

/**
 * The effects that count (D3): not deleted, from a live activity. An effect of
 * a trashed activity is hidden, and comes back when the activity is restored.
 */
export function liveEffects(effects: readonly Effect[], tasks: ReadonlyMap<string, Task>): Effect[] {
  return effects
    .filter((e) => !e.deleted_at && e.source_kind === 'activity' && e.target_kind !== 'activity' && e.amount !== 0)
    .filter((e) => {
      const source = tasks.get(e.source_id)
      return !!source && isOpenActivity(source)
    })
    .sort((a, b) => a.position - b.position || a.created_at - b.created_at || (a.id < b.id ? -1 : 1))
}

/** An activity's usual serving (habit_step), 1 when unset. */
export function servingOf(activity: Pick<Task, 'habit_step'>): number {
  const step = activity.habit_step
  return typeof step === 'number' && step > 0 ? step : 1
}

/** Each day's total of an activity: the sum of its tallies on every device. */
export function dayTotals(activityId: string, tallies: readonly HabitTally[]): Map<string, number> {
  return amountsOf(new Set([activityId]), tallies)
}

export interface ActivityLogPlan {
  changes: Change[]
  /** The day's total after the log. */
  total: number
  /** What the log added to the day's total (negative when a total went down). */
  added: number
}

/** One tally per app log. Older clients may have one aggregate per device and day. */
export function planActivityLog(activity: Task, tallies: readonly HabitTally[], date: string, how: AmountChange,
  device: string, now: number, today: string, entryId: string, note = ''): ActivityLogPlan | null {
  if (!isOpenActivity(activity) || !date || date > today) return null
  if ('add' in how ? !(how.add > 0) || !Number.isFinite(how.add) : !(how.exact >= 0) || !Number.isFinite(how.exact)) return null
  const sum = dayTotals(activity.id, tallies).get(date) ?? 0
  const delta = 'add' in how ? how.add : how.exact - sum
  const changes: Change[] = []
  if (delta > 0) {
    const key = device + ':log:' + entryId
    const patch = { series_id: activity.id, date, device: key, count: delta, created_at: now, deleted_at: null,
      ...(note.trim() ? { note: note.trim() } : {}) }
    changes.push({ entity: 'habit_tally', entityId: tallyId(activity.id, date, key), patch })
    return { changes, total: sum + delta, added: delta }
  }
  if (!('exact' in how) || delta === 0) return null
  // Corrections reduce the newest local additions first. Leave other devices alone.
  const mine: HabitTally[] = []
  let others = 0
  for (const x of tallies) {
    if (x.series_id !== activity.id || x.date !== date || x.deleted_at || !(x.count > 0)) continue
    if (x.device === device || x.device.startsWith(device + ':log:')) mine.push(x)
    else others += x.count
  }
  // Allocate the target oldest first. A clear always writes exact zeros.
  mine.sort((a, b) => a.created_at - b.created_at || a.id.localeCompare(b.id))
  let total = others
  for (const row of mine) {
    const count = Math.min(row.count, Math.max(0, how.exact - total))
    if (count !== row.count) changes.push({ entity: 'habit_tally', entityId: row.id,
      patch: { count, log_revision: Math.max(now, (row.log_revision ?? 0) + 1) } })
    total += count
  }
  return changes.length ? { changes, total, added: total - sum } : null
}

/** What "Log activity…" reads (D2): a name, then an optional amount and unit, as in `choc 45g`. */
export function parseActivityInput(text: string): { name: string; amount: number | null } {
  const trimmed = text.trim().replace(/\s+/g, ' ')
  const m = /^(.*\S)\s+(\d+(?:[.,]\d+)?)\s*\p{L}*\.?$/u.exec(trimmed)
  if (!m) return { name: trimmed, amount: null }
  return { name: m[1], amount: Number(m[2].replace(',', '.')) }
}

export type ActivityMatch = { activity: Task } | { error: 'none' } | { error: 'ambiguous'; names: string[] }

/**
 * The activity a name means (D2): equal ignoring case wins; otherwise one
 * activity whose name, or a word of it, starts with the name. More than one is
 * ambiguous and named; none is refused.
 */
export function matchActivity(name: string, activities: readonly Task[]): ActivityMatch {
  const q = name.trim().toLocaleLowerCase()
  if (!q) return { error: 'none' }
  const live = activities.filter(isListedActivity)
  const exact = live.filter((a) => a.title.trim().toLocaleLowerCase() === q)
  if (exact.length === 1) return { activity: exact[0] }
  const found = exact.length > 1 ? exact : live.filter((a) => {
    const title = a.title.trim().toLocaleLowerCase()
    return title.startsWith(q) || title.split(/\s+/).some((w) => w.startsWith(q))
  })
  if (found.length === 1) return { activity: found[0] }
  if (found.length === 0) return { error: 'none' }
  return { error: 'ambiguous', names: found.map((a) => a.title).sort((a, b) => a.localeCompare(b)) }
}

/** An amount in an activity's unit, as rows and toasts say it: "45 g", "£14", "2". Up to two decimals, as typed. */
export function amountText(amount: number, unit: string, locale = 'en'): string {
  const places = Number.isInteger(amount) ? 0 : Number.isInteger(amount * 10) ? 1 : 2
  return formatMeasure({ unit, format: 'number', places }, amount, locale)
}

// ---- what activities move (D4): worked out from logs and effects, never stored ----

/** One activity's part of a day's amount on a target: its day total and what that adds. */
export interface ActivityPart {
  activityId: string
  title: string
  /** The activity's total for the day, in its own unit. */
  count: number
  /** count × the effect's amount. */
  amount: number
}

/**
 * Per day, what the activities with an effect on a target add to it (D4):
 * Σ day total × effect amount, with each activity's part. Effects of a deleted
 * or trashed activity, and deleted effects, count for nothing.
 */
export function activityAmounts(targetKind: string, targetId: string, effects: readonly Effect[], tasks: readonly Task[], tallies: readonly HabitTally[]): Map<string, ActivityPart[]> {
  tallies = effectiveTallies(tasks, effects, tallies)
  const byId = new Map(tasks.map((x) => [x.id, x]))
  const out = new Map<string, ActivityPart[]>()
  for (const e of liveEffects(effects, byId)) {
    if (e.target_kind !== targetKind || e.target_id !== targetId) continue
    const activity = byId.get(e.source_id)!
    for (const [date, count] of dayTotals(activity.id, tallies)) {
      const list = out.get(date) ?? []
      const same = list.find((p) => p.activityId === activity.id)
      if (same) same.amount += count * e.amount
      else list.push({ activityId: activity.id, title: activity.title, count, amount: count * e.amount })
      out.set(date, list)
    }
  }
  return out
}

/** A reading worked out from an activity's logs (D4): shown in a measure's history, never edited there. */
export type ActivityReading = GoalMetricEntry & { activity: { id: string; title: string; count: number } }

export function isActivityReading(r: GoalMetricEntry): r is ActivityReading {
  return 'activity' in r && !!(r as ActivityReading).activity
}

/**
 * The readings activities add to counted measures (D4): one add per measure,
 * day and activity. They sort before the day's own readings (created_at -1), so
 * a value set on a day includes that day's activity amounts.
 */
export function activityReadings(measures: readonly Measure[], effects: readonly Effect[], tasks: readonly Task[], tallies: readonly HabitTally[]): ActivityReading[] {
  const out: ActivityReading[] = []
  for (const m of measures) {
    if (m.deleted_at || m.kind !== 'counted') continue
    for (const [date, parts] of activityAmounts('measure', m.id, effects, tasks, tallies)) {
      for (const p of parts) {
        out.push({
          id: `activity:${p.activityId}:${m.id}:${date}`, goal_id: '', measure_id: m.id, date, value: p.amount, mode: '', note: '',
          created_at: -1, deleted_at: null, _clock: {}, activity: { id: p.activityId, title: p.title, count: p.count },
        } as ActivityReading)
      }
    }
  }
  return out
}

/** An Average goal's values "from activities" (D4): each day's sum over the goal's effects. */
export function activityGoalValues(goalId: string, effects: readonly Effect[], tasks: readonly Task[], tallies: readonly HabitTally[]): Map<string, number[]> {
  const out = new Map<string, number[]>()
  for (const [date, parts] of activityAmounts('goal', goalId, effects, tasks, tallies)) out.set(date, [parts.reduce((sum, p) => sum + p.amount, 0)])
  return out
}
