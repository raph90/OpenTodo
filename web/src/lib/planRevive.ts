// A habit a planned check-in used up (goal-plans, PR 192 and 193 reviews): repair completes a
// series with no free day left, so when that check-in reopens, by Clear or by Undo, the habit
// reopens with it. A habit ended on its own before, graduated, or with days left stays as it is.
import { db } from './db'
import { isGraduated } from './habits'
import type { Change } from './ops'
import { currentOccurrence, isOccurrenceRecord, recordDate, seriesRule } from './recurring'
import type { Task } from './types'

/**
 * The series the planned check-in `record` (dated today or later) used up: completed at or after
 * `since` (the check-in's completion, or the batch that wrote it) and with no free day left.
 */
export async function usedUpBy(record: Task, since: number, today: string): Promise<string | null> {
  const date = recordDate(record)
  if (!record.series_id || !record.plan_goal_id || !date || date < today) return null
  const series = await db.tasks.get(record.series_id)
  if (!series?.completed_at || series.deleted_at || series.completed_at < since || isGraduated(series)) return null
  const open = { ...series, completed_at: null }
  const rule = seriesRule(open)
  return rule && currentOccurrence(open, rule, await db.tasks.toArray(), today) === null ? series.id : null
}

/**
 * After an Undo: the habits to reopen for the planned check-ins it changed. `forward` holds what
 * the Undo took back (each record's values before it). A check-in it left open may have used up
 * its habit; one it turned from Done or Tiny back to Skipped or Failed frees a repetition again,
 * as `freedBy` does for the change itself (PR 192 review).
 */
export async function revivals(forward: readonly { entity: string; entityId: string; patch: Record<string, unknown> }[], since: number, today: string): Promise<Change[]> {
  const out = new Map<string, Change>()
  for (const c of forward) {
    if (c.entity !== 'task') continue
    const record = await db.tasks.get(c.entityId)
    if (!record || record.deleted_at || !isOccurrenceRecord(record)) continue
    const series = c.patch.completed_at != null && !record.completed_at
      ? await usedUpBy(record, since, today)
      : c.patch.skipped === false && record.skipped ? await freedBy({ ...record, ...c.patch } as Task, record, today, since) : null
    if (series) out.set(series, { entity: 'task', entityId: series, patch: { completed_at: null } })
  }
  return [...out.values()]
}

/**
 * The series repair completed after the done check-in `record` that `patched` (the record turned
 * Skipped or Failed) frees: a skip does not use a `for N times` repetition, so a day is free again.
 * `since`: the series must have ended at or after it too (an Undo passes its batch's time).
 */
export async function freedBy(record: Task, patched: Task, today: string, since = record.completed_at ?? 0): Promise<string | null> {
  if (!record.series_id || !record.completed_at || record.skipped || !patched.skipped) return null
  const series = await db.tasks.get(record.series_id)
  // Ended by repair after the Done (or, for an Undo, after the undone batch); not by hand before.
  if (!series?.completed_at || series.deleted_at || series.completed_at < Math.max(record.completed_at, since) || isGraduated(series)) return null
  const open = { ...series, completed_at: null }
  const rule = seriesRule(open)
  const rows = (await db.tasks.toArray()).map((t) => (t.id === record.id ? patched : t))
  return rule && currentOccurrence(open, rule, rows, today) !== null ? series.id : null
}
