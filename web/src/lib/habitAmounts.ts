// Amount habits (OpenSpec change habit-targets, design D2, D3): what one press of
// the check button, Subtract or Set amount writes. Each device adds to its own
// tally of the day, so two offline devices never lose an addition; reaching the
// day's goal checks the day in as any check-in does, falling below it clears that
// check-in. Pure functions of the local rows, like habitLog.ts.
import { ACTIVITY_CHECK_IN, amountsOf, habitDays, habitGoal, historyRoot, pieceFor } from './habits'
import { planLog, planPastDay, scheduledToday } from './habitLog'
import { nameId, occurrenceId } from './ids'
import { lineageOf } from './lineage'
import type { Change } from './ops'
import type { ActivityRestore, HabitTally, Task } from './types'

/** The tally and the completion share one write clock (offline-actions D2). */
export function activityRestore(series: Task, record: Task | undefined, changes: Change[]): ActivityRestore {
  return {
    advanced: changes.some((c) => c.entity === 'task' && c.entityId === series.id && 'due' in c.patch),
    due: series.due, start: series.start ?? null, deadline: series.deadline ?? null,
    record: record && !record.deleted_at ? {
      due: record.due, completed_at: record.completed_at, skipped: !!record.skipped, tiny: !!record.tiny, failed: !!record.failed,
    } : null,
  }
}

/** The own tally a device writes for an exact amount: the amount minus the other devices' counts, never below zero (habit-targets D2). */
export function ownForExact(others: number, exact: number): number {
  return Math.max(0, exact - others)
}

/** The id of a device's tally of a day (Go ids.NameID("habit-tally", …)). */
export function tallyId(seriesId: string, date: string, device: string): string {
  return nameId('habit-tally', `${seriesId}:${date}:${device}`)
}

/** Add (a negative step subtracts) or set an exact amount. */
export type AmountChange = { add: number } | { exact: number }

export interface AmountPlan {
  changes: Change[]
  /** The day's summed amount after the change. */
  amount: number
  goal: number
}

/**
 * The writes of an amount change on `date` from `device`: its own tally (never
 * below zero), and the check-in when the sum reaches the goal, or clearing it
 * when the sum falls below; clearing today's makes the series due today again, as
 * taking back a check-in does (planUncheck). Null for a habit without an amount or a future day.
 */
export function planAmount(series: Task, tasks: readonly Task[], tallies: readonly HabitTally[], date: string, how: AmountChange,
  device: string, now: number, today: string): AmountPlan | null {
  const goal = habitGoal(series)
  if (!goal || date > today) return null
  const pieces = lineageOf(series, tasks, true)
  if (date < today && historyRoot(series, tasks)?.habit_start_date &&
    habitDays(series, tasks, date, date, today, { tallies, storedDates: true })[0]?.state === 'blank') return null
  const ids = new Set(pieces.map((p) => p.task.id))
  const piece = pieceFor(series, tasks, date)
  const id = tallyId(piece.id, date, device)
  const mine = tallies.find((x) => x.id === id && !x.deleted_at)
  const own = mine?.count ?? 0
  const fills = tallies.filter((x) => !x.deleted_at && x.series_id === piece.id && x.date === date && x.device.startsWith(ACTIVITY_CHECK_IN))
  const fill = fills.reduce((n, x) => Math.max(n, x.count), 0)
  const sum = amountsOf(ids, tallies).get(date) ?? 0
  const others = sum - Math.max(own, 0)
  const recordId = occurrenceId(piece.id, date)
  const existing = tasks.find((x) => x.id === recordId && !x.deleted_at)
  const record = existing?.completed_at && !existing.skipped
  let next = 'add' in how ? Math.max(0, own + how.add) : ownForExact(others, how.exact)
  let amount = others + next
  if (device.startsWith(ACTIVITY_CHECK_IN)) {
    if (record && !fill) return null
    // Copy the existing fill without adding it to the total again.
    next += fill
  }
  const changes: Change[] = [mine
    ? { entity: 'habit_tally', entityId: id, patch: { count: next } }
    : { entity: 'habit_tally', entityId: id, patch: { series_id: piece.id, date, device, count: next, created_at: now, deleted_at: null } }]
  // A correction can also spend task progress, but never another device's manual tally.
  const target = Math.max(0, 'add' in how ? sum + how.add : how.exact)
  if (amount > target && !device.startsWith('check-in:')) {
    // Lower every copy to the corrected fill. Spending one copy alone would expose the next.
    const takeFill = Math.min(amount - target, fill)
    for (const row of fills) {
      if (row.count > fill - takeFill) changes.push({ entity: 'habit_tally', entityId: row.id, patch: { count: fill - takeFill } })
    }
    amount -= takeFill
    for (const row of tallies) {
      if (amount <= target) break
      if (row.deleted_at || row.date !== date || row.series_id !== piece.id || !row.device.startsWith('check-in:') || row.device.startsWith(ACTIVITY_CHECK_IN) || !(row.count > 0)) continue
      const take = Math.min(amount - target, row.count)
      changes.push({ entity: 'habit_tally', entityId: row.id, patch: { count: row.count - take } })
      amount -= take
    }
  }
  if (amount >= goal && !record) {
    const log = planLog(series, tasks, date, 'done', '', now, today)
    if (Array.isArray(log) && log.length) {
      if (device.startsWith(ACTIVITY_CHECK_IN) && log.some((c) => c.entityId === recordId && c.patch.completed_at)) {
        changes[0].patch.activity_restore = activityRestore(piece, existing, log)
      }
      changes.push(...log)
      if (date === today) changes.push(...scheduledToday(tasks, today, recordId, now))
    }
  } else if (amount < goal && record) {
    changes.push(...(planPastDay(series, tasks, date, 'clear', now, today) ?? []))
  }
  return { changes, amount, goal }
}
