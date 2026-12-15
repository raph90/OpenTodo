// Activities (OpenSpec change activities): habits logged whenever they happen,
// with no schedule, streak or reminders, and what logging one moves.
import { ownForExact, tallyId, type AmountChange } from './habitAmounts'
import { formatMeasure } from './measures'
import type { Change } from './ops'
import type { Effect, HabitTally, Task } from './types'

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
 * The effects that count (D3): not deleted, from a live activity. An effect of
 * a trashed activity is hidden, and comes back when the activity is restored.
 */
export function liveEffects(effects: readonly Effect[], tasks: ReadonlyMap<string, Task>): Effect[] {
  return effects
    .filter((e) => !e.deleted_at && e.source_kind === 'activity' && e.amount !== 0)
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
  const out = new Map<string, number>()
  for (const t of tallies) {
    if (t.deleted_at || !t.date || t.series_id !== activityId || !(t.count > 0)) continue
    out.set(t.date, (out.get(t.date) ?? 0) + t.count)
  }
  return out
}

export interface ActivityLogPlan {
  changes: Change[]
  /** The day's total after the log. */
  total: number
  /** What the log added to the day's total (negative when a total went down). */
  added: number
}

/**
 * The writes of logging an activity on `date` from `device` (D2): this
 * device's own tally of the day, never below zero, and no check-in. `add`
 * must be above zero; `exact` sets the day's total. Null for a future day, a
 * refused amount or something that is not an activity.
 */
export function planActivityLog(activity: Task, tallies: readonly HabitTally[], date: string, how: AmountChange,
  device: string, now: number, today: string): ActivityLogPlan | null {
  if (!isOpenActivity(activity) || date > today) return null
  if ('add' in how ? !(how.add > 0) || !Number.isFinite(how.add) : !(how.exact >= 0) || !Number.isFinite(how.exact)) return null
  const id = tallyId(activity.id, date, device)
  const mine = tallies.find((x) => x.id === id && !x.deleted_at)
  const own = Math.max(mine?.count ?? 0, 0)
  const sum = dayTotals(activity.id, tallies).get(date) ?? 0
  const others = sum - own
  const next = 'add' in how ? own + how.add : ownForExact(others, how.exact)
  const change: Change = mine
    ? { entity: 'habit_tally', entityId: id, patch: { count: next } }
    : { entity: 'habit_tally', entityId: id, patch: { series_id: activity.id, date, device, count: next, created_at: now, deleted_at: null } }
  return { changes: [change], total: others + next, added: next - own }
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
  const live = activities.filter(isOpenActivity)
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
