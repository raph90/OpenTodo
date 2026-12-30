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

/** After an Undo: the habits to reopen for the planned check-ins among `ids` it left open. */
export async function revivals(ids: Iterable<string>, since: number, today: string): Promise<Change[]> {
  const out = new Map<string, Change>()
  for (const id of new Set(ids)) {
    const record = await db.tasks.get(id)
    if (!record || record.deleted_at || record.completed_at || !isOccurrenceRecord(record)) continue
    const series = await usedUpBy(record, since, today)
    if (series) out.set(series, { entity: 'task', entityId: series, patch: { completed_at: null } })
  }
  return [...out.values()]
}

/**
 * The series repair completed after the done check-in `record` that `patched` (the record turned
 * Skipped or Failed) frees: a skip does not use a `for N times` repetition, so a day is free again.
 */
export async function freedBy(record: Task, patched: Task, today: string): Promise<string | null> {
  if (!record.series_id || !record.completed_at || record.skipped || !patched.skipped) return null
  const series = await db.tasks.get(record.series_id)
  if (!series?.completed_at || series.deleted_at || series.completed_at < record.completed_at || isGraduated(series)) return null
  const open = { ...series, completed_at: null }
  const rule = seriesRule(open)
  const rows = (await db.tasks.toArray()).map((t) => (t.id === record.id ? patched : t))
  return rule && currentOccurrence(open, rule, rows, today) !== null ? series.id : null
}
