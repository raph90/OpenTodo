// Activities inside a habit check-in (fork change checkin-activities): ordinary activity
// logs that carry the check-in record's id in `checkin_id`. They count as any log does;
// this is only the tie, read by the check-in's dialog, an activity's History and the
// Undo toast of a check-in taken back.
import { db } from './db'
import { applyChanges } from './habitActions'
import { hlcNow } from './hlc'
import { t } from './i18n'
import { originalTallies } from './linkedActivities'
import type { Change } from './ops'
import { withTallyLock } from './tallyLock'
import type { HabitTally } from './types'

/** The live logs inside the check-in `recordId`, newest first: superseded revisions and removed logs left out. */
export function logsOfCheckIn(tallies: readonly HabitTally[], recordId: string): HabitTally[] {
  const tied = tallies.filter((r) => r.checkin_id === recordId)
  return originalTallies(tied).filter((r) => !r.deleted_at && r.count > 0 && !!r.date)
    .sort((a, b) => b.created_at - a.created_at || b.id.localeCompare(a.id))
}

/** How many live logs the check-in `recordId` holds, from the device's rows. */
async function countCheckInActivities(recordId: string): Promise<number> {
  return logsOfCheckIn(await db.habitTallies.filter((r) => r.checkin_id === recordId).toArray(), recordId).length
}

/** Removes every log inside the check-in `recordId` as one undoable change; null when it has none. */
export function removeCheckInActivities(recordId: string, now = Date.now()) {
  return withTallyLock(async () => {
    const logs = logsOfCheckIn(await db.habitTallies.filter((r) => r.checkin_id === recordId).toArray(), recordId)
    if (!logs.length) return null
    const changes: Change[] = logs.map((r) => ({ entity: 'habit_tally', entityId: r.id, patch: { deleted_at: now, log_revision: hlcNow() } }))
    return applyChanges(changes, t('{n, plural, one {Removed # activity} other {Removed # activities}}', { n: logs.length }))
  })
}

/** The check-in `recordId` with how many logs it holds, read before it changes; null when it holds none. */
export async function recordWithActivities(recordId: string): Promise<{ recordId: string; n: number } | null> {
  const n = await countCheckInActivities(recordId)
  return n ? { recordId, n } : null
}

/**
 * The record id of `seriesId`'s check-in on `date` (today's check-in day when absent), read before
 * it is taken back or cleared, with how many logs it holds; null when it holds none.
 */
export async function checkInWithActivities(seriesId: string, date?: string): Promise<{ recordId: string; n: number } | null> {
  const [{ lineageRows }, { pieceFor }, { habitCheckDay }, { occurrenceId }, { logicalToday }] = await Promise.all([
    import('./lineageRows'), import('./habits'), import('./habitDay'), import('./ids'), import('./dates')])
  const series = await db.tasks.get(seriesId)
  if (!series) return null
  const rows = await lineageRows(seriesId)
  const day = date ?? habitCheckDay(series, logicalToday(), rows)
  if (!day) return null
  // Only the record the change writes (setPastDay, uncheckToday): after "This and following" the
  // original piece may hold a check-in of the same day with its own activities (PR 218 review).
  return recordWithActivities(occurrenceId(pieceFor(series, rows, day).id, day))
}

/** Whether the check-in `recordId` is still done or tiny, after a change that may have cleared it. */
export async function isKeptCheckIn(recordId: string): Promise<boolean> {
  const r = await db.tasks.get(recordId)
  return !!r && !r.deleted_at && r.completed_at != null && !r.skipped && !r.failed && !r.slipped
}
