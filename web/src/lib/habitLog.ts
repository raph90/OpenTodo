// Logging a habit's day without the app's screens (OpenSpec change
// habits-assistant, design D2): Set a past day (habits-home D6) and the routine
// step Log a habit on a device, the same writes as the server's log_habit
// (internal/habits PlanLog). Pure functions of the local rows.
import { localDate } from './dates'
import { habitDays, habitGoal, habitRule, habitTarget, habitViewDate, isAvoidHabit, isOpenHabit, pieceFor, editableDay } from './habits'
import { lineageOf } from './lineage'
import { occurrenceId } from './ids'
import type { Change } from './ops'
import { moveDates, occurrenceFields, recordDate, standOn } from './recurring'
import { planActOn } from './seriesPlan'
import type { HabitTally, Task } from './types'

/** What a past day (or an avoidance habit's day) can be set to (habits-home D6, habit-avoidance). */
/** `failed`: a skip that counts against the habit (habit-failed D1). */
export type DayChoice = 'done' | 'tiny' | 'skipped' | 'failed' | 'slipped' | 'clear'

export function dayChoiceFor(series: Task, choice: DayChoice): DayChoice | null {
  if (!isAvoidHabit(series)) return choice === 'slipped' ? null : choice
  if (choice === 'done' || choice === 'tiny') return null
  return choice === 'failed' ? 'slipped' : choice
}

/** Today's check-in also answers the other open entries moved to today (habit-scheduled-entry). */
export function movedEntries(rows: readonly Task[], today: string, recordId: string): Task[] {
  return rows.filter((x) => x.series_id && x.id !== recordId && !x.completed_at && !x.deleted_at && localDate(x.due) === today)
}

export function scheduledToday(rows: readonly Task[], today: string, recordId: string, now: number): Change[] {
  return movedEntries(rows, today, recordId)
    .map((x) => ({ entity: 'task', entityId: x.id, patch: { deleted_at: now } }))
}

// A scheduled check-in moves the series and writes the record in the same op batch.
// A standalone extra check-in (or a later reschedule) must not pull the series back.
function movedWithRecord(series: Task, record: Task): boolean {
  const due = series._clock.due
  // Without a due-field clock, retain the existing clear behavior for legacy rows.
  return !due || [record._clock.created_at, record._clock.completed_at, record._clock.skipped]
    .some((clock) => clock?.ts === due.ts && clock.device === due.device)
}

/**
 * Setting a past scheduled day (D6): Done, Tiny, Skipped, Failed and Slipped write that date's
 * record (the derived id of the piece whose range holds it) without moving the
 * series; Clear tombstones it so a build day reads as missed and an avoid day as clean.
 * On an amount habit
 * Clear also zeroes the day's `tallies` (as a Subtract does), since the day
 * follows them: without that it would read done again from the amounts. Null
 * when there is nothing to write (Clear on a day without a record or tallies).
 * Callers that write the tallies themselves (planAmount) pass none.
 */
export function planPastDay(series: Task, tasks: readonly Task[], date: string, choice: DayChoice, now: number, today: string | null, tallies: readonly HabitTally[] = []): Change[] | null {
  const outcome = dayChoiceFor(series, choice)
  if (!outcome) return null
  choice = outcome
  const piece = pieceFor(series, tasks, date)
  const id = occurrenceId(piece.id, date)
  const existing = tasks.find((x) => x.id === id && !x.deleted_at)
  if (choice === 'clear') {
    const changes: Change[] = existing ? [{ entity: 'task', entityId: id, patch: { deleted_at: now } }] : []
    // Clearing today's check-in or skip brings the habit back to today, as taking it back does, so
    // today is due again rather than missed with the habit stood on a later day (habit-skip-fixes).
    const due = series.due?.date
    if (existing && date === today && !isAvoidHabit(series) && piece.id === series.id && due && due > today && movedWithRecord(series, existing)) {
      const pieces = new Set(lineageOf(series, tasks).map((p) => p.task.id))
      const later = tasks.some((x) => !x.deleted_at && x.id !== id && !!x.series_id && pieces.has(x.series_id) && (recordDate(x) ?? '') > today)
      if (!later) changes.push({ entity: 'task', entityId: series.id, patch: moveDates(series, today, today) })
    }
    if (habitGoal(series) > 0) {
      const ids = new Set(lineageOf(series, tasks, true).map((p) => p.task.id))
      for (const x of tallies) if (x.date === date && ids.has(x.series_id) && !x.deleted_at && x.count > 0) changes.push({ entity: 'habit_tally', entityId: x.id, patch: { count: 0 } })
    }
    return changes.length ? changes : null
  }
  const state = { completed_at: now, skipped: choice === 'skipped' || choice === 'failed', failed: choice === 'failed', slipped: choice === 'slipped', tiny: choice === 'tiny' }
  if (existing) {
    // Open entries use the series time; completed ones use their own time (measureOf).
    if (!existing.completed_at && habitViewDate(piece, date, undefined, existing.due) !== habitViewDate(piece, date)) {
      return [{ entity: 'task', entityId: id, patch: { ...state, due: moveDates(piece, date, today ?? date).due } }]
    }
    return [{ entity: 'task', entityId: id, patch: state }]
  }
  return [{ entity: 'task', entityId: id, patch: { ...occurrenceFields(piece, date, now, today ?? date), ...state } }]
}

/**
 * Setting a day from a habit's screens (D6): planPastDay, except on the day an
 * overdue habit still stands on (overdue-habit-past-days). There Done, Tiny and
 * Skipped act on that occurrence as on its own day: the record is written and the
 * series moves to its next scheduled day without a record, so it never passes today
 * unrecorded. A target or amount habit, and Clear, keep planPastDay; clearing today's
 * record also brings back a series that moved past today, as taking back a check-in
 * does, so the habit is due today again wherever it was completed from (#3912).
 */
export function planSetDay(series: Task, tasks: readonly Task[], date: string, choice: DayChoice, now: number, today: string, tallies: readonly HabitTally[] = []): Change[] | null {
  const due = series.due?.date
  if (choice !== 'clear' && choice !== 'slipped' && due === date && date < today && !isAvoidHabit(series) && !habitTarget(series) && habitGoal(series) <= 0) {
    // `date` as the plan's today: the occurrence is acted on as on its own day, not caught up to today.
    const plan = planActOn(series, null, choice === 'skipped' || choice === 'failed' ? { kind: 'skip', failed: choice === 'failed' } : { kind: 'complete', tiny: choice === 'tiny' }, tasks, now, date)
    if (plan?.end) return [{ entity: 'task', entityId: series.id, patch: { completed_at: now } }]
    if (plan) return plan.changes
  }
  return planPastDay(series, tasks, date, choice, now, today, tallies)
}

/** Why a log cannot be planned (the server's codes). */
export type LogRefusal = 'not_a_habit' | 'invalid_input'

/**
 * Logs `date` of a habit as `state`, with an optional note (log_habit): its own
 * date completes or skips the current occurrence and moves the series; today while
 * it is overdue does the same with the series stood on today, so today is recorded
 * and the missed days stay missed (fork: habit-overdue-today; the server's PlanLog
 * keeps upstream's rule); an earlier scheduled day (or any day of an avoidance
 * habit) writes its record alone.
 */
export function planLog(series: Task, tasks: readonly Task[], date: string, state: Exclude<DayChoice, 'clear'>, note: string, now: number, today: string): Change[] | LogRefusal {
  if (!isOpenHabit(series) || !habitRule(series)) return 'not_a_habit'
  if (date > today) return 'invalid_input'
  const avoid = isAvoidHabit(series)
  if (avoid && (state === 'done' || state === 'tiny')) return 'invalid_input'
  if (!avoid && state === 'slipped') return 'invalid_input'
  const due = series.due?.date
  const withNote = (cs: Change[], recordId: string) => {
    if (note) for (const c of cs) if (c.entityId === recordId) c.patch.description = note
    return cs
  }
  if (!avoid && due && (date === due || (date === today && due < today))) {
    // An overdue habit's own day is acted on as on that day, as planSetDay does (overdue-habit-past-days).
    const at = date === due && due < today && !habitTarget(series) ? date : today
    const plan = planActOn(due < today ? standOn(series, today, today) : series, null, state === 'skipped' || state === 'failed' ? { kind: 'skip', failed: state === 'failed' } : { kind: 'complete', tiny: state === 'tiny' }, tasks, now, at)
    if (!plan) return 'invalid_input'
    if (plan.end) return [{ entity: 'task', entityId: series.id, patch: { completed_at: now, tiny: state === 'tiny' } }]
    return withNote(plan.changes, plan.recordId)
  }
  // The current logical day can be an extra check-in even when it is off schedule.
  const extra = date === today && due && date < due && (state === 'done' || state === 'tiny')
  if (!extra) {
    const [cell] = habitDays(series, tasks, date, date, today, { storedDates: true })
    if (!cell || !editableDay(cell, today, !!habitTarget(series))) return 'invalid_input'
  }
  const cs = planPastDay(series, tasks, date, state, now, today) ?? []
  return withNote(cs, occurrenceId(pieceFor(series, tasks, date).id, date))
}

/**
 * Takes back today's check-in (OpenSpec change habits-complete, design D4): today's
 * done or tiny record goes, and a series that moved past today is due today again,
 * its time, start and deadline moved alike. When a later day of the lineage has been
 * recorded since (an early check-in), only the record goes. Null when there is nothing
 * to take back, and for an amount habit, whose day follows its tallies.
 */
export function planUncheck(series: Task, tasks: readonly Task[], today: string, now: number): Change[] | null {
  if (!isOpenHabit(series) || habitGoal(series) > 0) return null
  const piece = pieceFor(series, tasks, today)
  const id = occurrenceId(piece.id, today)
  const record = tasks.find((x) => x.id === id && !x.deleted_at)
  if (!record?.completed_at || record.skipped) return null
  // A check-in on a goal's plan goes back to open, so the plan keeps it (fork change goal-plans D2).
  if (record.plan_goal_id) return [{ entity: 'task', entityId: id, patch: { completed_at: null, skipped: false } }]
  const changes: Change[] = [{ entity: 'task', entityId: id, patch: { deleted_at: now } }]
  const due = series.due?.date
  if (piece.id !== series.id || !due || due <= today || !movedWithRecord(series, record)) return changes
  const pieces = new Set(lineageOf(series, tasks).map((p) => p.task.id))
  const later = tasks.some((x) => !x.deleted_at && !!x.series_id && pieces.has(x.series_id) && (recordDate(x) ?? '') > today)
  if (!later) changes.push({ entity: 'task', entityId: series.id, patch: moveDates(series, today, today) })
  return changes
}
