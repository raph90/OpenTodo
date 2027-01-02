// A habit day's instances (OpenSpec change habit-times D3): one per set time, each with its
// record (habit_instance) or none. Pure: Today, the calendar, slots and the Habits page read it;
// habitInstanceActions writes through planInstance.
import { logicalDay } from './dates'
import { hasInstances, normaliseTimes } from './habitTimes'
import { habitExtraReminderId, habitReminderId } from './habitReminders'
import { habitGoal, habitStep, isAvoidHabit, type DayCell } from './habits'
import { nameId } from './ids'
import type { Change } from './ops'
import type { HabitInstance, Task } from './types'

export type InstanceState = 'pending' | 'done' | 'tiny' | 'skipped'

export interface DayInstance {
  id: string
  /** The set time it stands for (its record's key). */
  time: string
  /** Where it stands that day: moved_to, else its set time. */
  at: string
  state: InstanceState
  record: HabitInstance | null
  /** A stand-in's only: the set time it serves (D3), the time a reminder of that time acts on. */
  standsFor?: string
}

export const instanceId = (seriesId: string, date: string, time: string): string => nameId('habit-instance', `${seriesId}:${date}:${time}`)

/** Display overrides for a day's scheduled times, keyed independently of the destination. */
/** Whether a habit's time was placed or moved that day, even to the time it already had (habit-place-part). */
export function placedTimes(records: readonly HabitInstance[], date: string) {
  const ids = new Set(records.filter((r) => r.date === date && !r.deleted_at && r.moved_to && r.outcome === 'open').map((r) => r.id))
  return (id: string, time: string) => ids.has(instanceId(id, date, time))
}

export function movedTimes(records: readonly HabitInstance[], date: string) {
  const moves = new Map<string, string>()
  for (const r of records) {
    if (r.date === date && !r.deleted_at && r.moved_to && r.outcome === 'open') moves.set(r.id, r.moved_to)
  }
  return (id: string, time: string) => moves.size ? moves.get(instanceId(id, date, time)) ?? time : time
}

/** Which of `times` a habit reminder serves: the habit's own reminder the first, its n-th later reminder the n-th (-1: none). */
export const timeReminderIndex = (seriesId: string, times: readonly string[], reminderId: string): number =>
  [habitReminderId(seriesId), ...times.slice(1).map((_, n) => habitExtraReminderId(seriesId, n + 1))].indexOf(reminderId)

/**
 * Whether a habit time's reminder stays quiet when it fires (habit-times D5): its instance that
 * day is done, tiny, skipped or moved (a moved instance fires only its one-off). The web twin of
 * instanceQuiet in internal/push, read by local delivery (the in-app watcher, the shell's schedule).
 */
export function instanceQuiet(task: Pick<Task, 'id' | 'habit' | 'habit_times' | 'habit_amount'>, reminderId: string, fireAt: number, recordOf: (id: string) => HabitInstance | undefined,
  recordsOf?: (seriesId: string) => readonly HabitInstance[]): boolean {
  if (!task.habit) return false
  const times = normaliseTimes(task.habit_times ?? [])
  if (!hasInstances(task, times)) return false
  const k = timeReminderIndex(task.id, times, reminderId)
  if (k < 0) return false
  const date = logicalDay(fireAt)
  let r = recordOf(instanceId(task.id, date, times[k]))
  // No record at the set time: one left at a time a Times edit removed may stand in for it, as the app shows the day (#42 C6).
  if ((!r || r.deleted_at) && recordsOf) r = dayInstances(task.id, date, times, recordsOf(task.id)).find((i) => i.standsFor === times[k])?.record ?? undefined
  return !!r && !r.deleted_at && (r.outcome !== 'open' || r.moved_to != null)
}

/** The instance records of each series, for instanceQuiet's stand-ins. */
export function recordsBySeries(records: Iterable<HabitInstance>): (seriesId: string) => readonly HabitInstance[] {
  const by = new Map<string, HabitInstance[]>()
  for (const r of records) {
    const list = by.get(r.series_id)
    if (list) list.push(r)
    else by.set(r.series_id, [r])
  }
  return (id) => by.get(id) ?? []
}

const stateOf = (r: HabitInstance | null): InstanceState =>
  !r || r.deleted_at || r.outcome === 'open' ? 'pending' : r.outcome

const minutesOf = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/**
 * The day's instances, sorted by the time each stands at. A done or moved record of a time
 * that is no longer set stands in for the free set time nearest its own time (D3): each orphan,
 * in time order, takes the nearest set time without a record (ties go to the earlier one).
 * Orphans beyond the free times are dropped, so editing times mid-day never asks for more
 * instances than there are times.
 */
export function dayInstances(seriesId: string, date: string, times: readonly string[], records: readonly HabitInstance[]): DayInstance[] {
  const mine = records.filter((r) => r.series_id === seriesId && r.date === date && !r.deleted_at)
  const byTime = new Map(mine.map((r) => [r.time, r]))
  const orphans = mine.filter((r) => !times.includes(r.time)).sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0))
  const free = times.filter((t) => !byTime.has(t)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  // Each orphan, in time order, takes the nearest remaining free set time (ties: the earlier).
  const replaced = new Set<string>()
  const standIn = new Map<HabitInstance, string>()
  for (const r of orphans) {
    let best: string | null = null
    for (const t of free) {
      if (replaced.has(t)) continue
      if (best === null || Math.abs(minutesOf(t) - minutesOf(r.time)) < Math.abs(minutesOf(best) - minutesOf(r.time))) best = t
    }
    if (best === null) break
    replaced.add(best)
    standIn.set(r, best)
  }
  const out: DayInstance[] = []
  for (const time of times) {
    if (replaced.has(time)) continue
    const record = byTime.get(time) ?? null
    out.push({ id: instanceId(seriesId, date, time), time, at: record?.moved_to ?? time, state: stateOf(record), record })
  }
  for (const r of orphans.filter((o) => standIn.has(o))) out.push({ id: r.id, time: r.time, at: r.moved_to ?? r.time, state: stateOf(r), record: r, standsFor: standIn.get(r) })
  return out.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
}

export function dayShare(list: readonly DayInstance[]): { done: number; total: number; tiny: boolean; skipped: boolean } {
  return {
    done: list.filter((i) => i.state === 'done' || i.state === 'tiny').length,
    total: list.length,
    tiny: list.some((i) => i.state === 'tiny'),
    skipped: list.some((i) => i.state === 'skipped'),
  }
}

export const nextPending = (list: readonly DayInstance[]): DayInstance | null => list.find((i) => i.state === 'pending') ?? null

/** Whether setting `changing` to `to` keeps the day: every other instance done, none skipped (D3). */
export function completesDay(list: readonly DayInstance[], changing: DayInstance, to: InstanceState): boolean {
  if (to !== 'done' && to !== 'tiny') return false
  return list.every((i) => i.id === changing.id || i.state === 'done' || i.state === 'tiny')
}

/** The write of one instance's record: the whole row on create, else the patch. */
export function planInstance(i: DayInstance, seriesId: string, date: string, patch: Partial<Pick<HabitInstance, 'outcome' | 'moved_to' | 'completed_at'>>, now: number): Change {
  if (i.record && !i.record.deleted_at) return { entity: 'habit_instance', entityId: i.id, patch }
  return { entity: 'habit_instance', entityId: i.id, patch: { series_id: seriesId, date, time: i.time, moved_to: null, outcome: 'open', completed_at: null, created_at: now, deleted_at: null, ...patch } }
}

/**
 * The thread's days with each partly done day's share (D6): instances done of the day's times,
 * set only while some but not all are done. A partly done earlier day is history, so it reads
 * missed even before the habit's first day record (it would otherwise be blank).
 */
export function withShares(cells: DayCell[], series: Task, times: readonly string[], records: readonly HabitInstance[]): DayCell[] {
  if (!hasInstances(series, times)) return cells
  return cells.map((c) => {
    // Only a day still open or missed takes a share: kept, skipped, rest and later days keep their own mark.
    if (c.state !== 'pending' && c.state !== 'missed' && c.state !== 'blank') return c
    const { done, total } = dayShare(dayInstances(series.id, c.date, times, records))
    if (done === 0 || done >= total) return c
    return { ...c, share: { done, total }, ...(c.state === 'blank' && !c.today ? { state: 'missed' as const } : {}) }
  })
}

/** The most placements a day an untimed habit gets (calendar-habit-placements D1). */
export const MAX_PLACEMENTS = 12

type Placeable = Pick<Task, 'id' | 'habit' | 'habit_amount' | 'habit_mode' | 'habit_step' | 'habit_times' | 'due' | 'completed_at' | 'deleted_at'>

/**
 * How many times a day a habit with no set times can be placed (calendar-habit-placements D1): an
 * amount habit as many as its goal takes steps, rounded up, at most 12 (Drink water, 3 in steps of
 * 1: 3); any other 1. A habit with instances places those instead.
 */
export function placementsOf(series: Pick<Task, 'habit_amount' | 'habit_mode' | 'habit_step'> & { habit_times?: readonly string[] | null }, times: readonly string[]): number {
  // Set times are instances of their own, whether or not the habit has an amount (PR 222 review).
  if (times.length > 0 || hasInstances(series, times) || isAvoidHabit(series)) return 1
  const goal = habitGoal(series)
  return goal > 0 ? Math.min(MAX_PLACEMENTS, Math.max(1, Math.ceil(goal / habitStep(series) - 1e-9))) : 1
}

/** The k-th placement's record key (D2): "" for the first, as a single placement has always been, then "#2", "#3"… */
export const placementKey = (k: number): string => (k <= 1 ? '' : `#${k}`)

/** Today's open placements of an untimed habit, by key (D3): the records with a time placed, in key order. */
export function placementsToday(seriesId: string, records: readonly HabitInstance[], today: string, n: number): { key: string; record: HabitInstance }[] {
  const out: { key: string; record: HabitInstance }[] = []
  for (let k = 1; k <= n; k++) {
    const key = placementKey(k)
    const record = records.find((r) => r.series_id === seriesId && r.date === today && r.time === key && !r.deleted_at && r.moved_to && r.outcome === 'open')
    if (record) out.push({ key, record })
  }
  return out
}

/**
 * Today's time a card's placement moves (OpenSpec change today-habit-deck D3): the first pending
 * instance not yet moved today, in set-time order; a habit without instances its first time, or ''
 * when it has none (its untimed record). Null when nothing is left to place: the day is kept or
 * skipped (the habit stands on another day), or that time was already placed.
 */
export function placeTarget(series: Placeable, times: readonly string[], records: readonly HabitInstance[], today: string): string | null {
  // A series standing on a missed day is still today's to place (stripHabits keeps it); a later one is not.
  if (!series.habit || series.completed_at || series.deleted_at || !series.due?.date || series.due.date > today) return null
  if (hasInstances(series, times)) {
    const set = [...times].sort()
    const list = dayInstances(series.id, today, times, records)
    return set.find((time) => list.some((i) => i.time === time && i.state === 'pending' && !i.record?.moved_to)) ?? null
  }
  const time = times[0] ?? series.due.time ?? ''
  if (time && !series.due.time) return null
  const taken = (key: string) => records.some((r) => r.series_id === series.id && r.date === today && r.time === key && !r.deleted_at && (r.moved_to || r.outcome !== 'open'))
  // An untimed habit placed several times a day: its next free placement (calendar-habit-placements D2).
  const n = time ? 1 : placementsOf(series, times)
  for (let k = 1; k <= n; k++) if (!taken(k === 1 ? time : placementKey(k))) return k === 1 ? time : placementKey(k)
  return null
}

/** How many placements are left today (D4): a habit with instances its pending ones not yet moved, any other 1 or 0. */
export function placeCount(series: Parameters<typeof placeTarget>[0], times: readonly string[], records: readonly HabitInstance[], today: string): number {
  if (placeTarget(series, times, records, today) === null) return 0
  if (!hasInstances(series, times)) {
    const n = series.due?.time ? 1 : placementsOf(series, times)
    return n - placementsToday(series.id, records, today, n).length
  }
  return dayInstances(series.id, today, times, records).filter((i) => i.state === 'pending' && !i.record?.moved_to && !i.standsFor).length
}
