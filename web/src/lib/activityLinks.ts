import { isOpenActivity, servingOf } from './activities'
import type { ProposedChange } from './assistantTypes'
import { logicalToday } from './dates'
import { db, tableOf } from './db'
import { planAmount, tallyId } from './habitAmounts'
import { dayInstances, planInstance } from './habitInstances'
import { planLog, planPastDay } from './habitLog'
import { habitGoal, isGraduated, isOpenHabit, pieceFor } from './habits'
import { habitTimesOf, hasInstances } from './habitTimes'
import { nameId, occurrenceId } from './ids'
import { lineageRows } from './lineageRows'
import type { Change } from './ops'
import { canEditTask, membershipMap } from './sharing'
import type { Effect, Op, Task } from './types'

export type ActivityEdit = { id: string; reverse: boolean | null }

export function activityEdits(source: string, edits: ActivityEdit[] = []): Change[] {
  const now = Date.now()
  return edits.map(({ id, reverse }) => ({ entity: 'effect', entityId: nameId('habit-activity', `${source}:${id}`),
    patch: reverse === null ? { deleted_at: now } : {
      source_kind: 'habit', source_id: source, target_kind: 'activity', target_id: id,
      trigger: reverse ? 'check_in' : '', created_at: now, deleted_at: null,
    },
  }))
}

function active(e: Effect) {
  return !e.deleted_at && e.target_kind === 'activity' && e.source_kind === 'habit'
}

const done = (row?: Task) => !!row?.completed_at && !row.deleted_at && !row.skipped

export async function checkLinkedHabits(activity: string, date: string, today: string, now: number, device: string) {
  const changes: Change[] = []
  const links = await db.effects.where('target_id').equals(activity).toArray()
  for (const id of new Set(links.filter((e) => active(e) && e.trigger === 'check_in').map((e) => e.source_id))) {
    const series = await db.tasks.get(id)
    if (!series || !isOpenHabit(series) || isGraduated(series) || !canEditTask(series, await membershipMap())) continue
    const rows = await lineageRows(id)
    const piece = pieceFor(series, rows, date)
    if (done(rows.find((r) => r.id === occurrenceId(piece.id, date)))) continue
    const goal = habitGoal(series)
    if (goal) {
      const tallies = await db.habitTallies.where('series_id').anyOf(rows.filter((r) => !r.series_id).map((r) => r.id)).toArray()
      const plan = planAmount(series, rows, tallies, date, { exact: goal }, device, now, today)
      if (plan) changes.push(...plan.changes)
    } else {
      const log = planLog(series, rows, date, 'done', '', now, today)
      changes.push(...(Array.isArray(log) ? log : planPastDay(series, rows, date, 'done', now, today) ?? []))
      const times = habitTimesOf(series, [])
      if (hasInstances(series, times)) {
        const records = await db.habitInstances.where('series_id').equals(id).toArray()
        for (const i of dayInstances(id, date, times, records)) {
          if (i.state !== 'done' && i.state !== 'tiny') changes.push(planInstance(i, id, date, { outcome: 'done', completed_at: now }, now))
        }
      }
    }
  }
  return changes
}

async function serving(link: Effect, date: string, complete: boolean, now: number): Promise<Change[]> {
  const device = `habit:${link.source_id}`
  const entityId = tallyId(link.target_id, date, device)
  const row = await db.habitTallies.get(entityId)
  if (!complete) return row && !row.deleted_at ? [{ entity: 'habit_tally', entityId, patch: { deleted_at: now } }] : []
  if (row && !row.deleted_at) return []
  const activity = await db.tasks.get(link.target_id)
  if (!activity || activity.project_id || !isOpenActivity(activity)) return []
  return [{ entity: 'habit_tally', entityId, patch: { series_id: activity.id, date, device,
    count: servingOf(activity), created_at: now, deleted_at: null } }]
}

// Expand once, before computing the inverse. Never treat a generated check-in as a new action.
export async function linkedChanges(changes: ProposedChange[]): Promise<ProposedChange[]> {
  const extra: Change[] = []
  for (const { entity, entityId, patch } of changes) {
    if (entity !== 'task' || !('completed_at' in patch || 'deleted_at' in patch || 'skipped' in patch)) continue
    const before = await db.tasks.get(entityId)
    const after = { ...before, ...patch, id: entityId } as Task
    if (done(before) === done(after)) continue
    const source = after.series_id ?? entityId
    const links = (await db.effects.where('source_id').equals(source).toArray()).filter(active)
    if (!links.length) continue
    const date = after.occurrence_date ?? after.due?.date
    if (!date) continue
    for (const e of links) extra.push(...await serving(e, date, done(after), Date.now()))
  }
  if (!extra.length) return changes
  const result = [...changes]
  for (const c of extra) result.push(await tableOf(c.entity).get(c.entityId) ? c : { ...c, create: true })
  return result
}

// Two offline devices can each finish part of a day without either writing its occurrence.
export async function mergedHabitDays(ops: Op[]): Promise<Change[]> {
  const changes: Change[] = []
  const days = new Map<string, { id: string; date: string }>()
  const today = logicalToday()
  for (const op of ops) {
    if (!(op.entity === 'habit_tally' && op.field === 'count' || op.entity === 'habit_instance' && op.field === 'outcome')) continue
    const row = op.entity === 'habit_tally' ? await db.habitTallies.get(op.entityId) : await db.habitInstances.get(op.entityId)
    if (!row?.date || row.date > today || row.deleted_at) continue
    const id = row.series_id
    const links = await db.effects.where('source_id').equals(id).toArray()
    if (links.some((e) => active(e) && e.created_at <= op.ts)) days.set(`${id}:${row.date}`, { id, date: row.date })
  }
  for (const { id, date } of days.values()) {
    const series = await db.tasks.get(id)
    if (!series || !isOpenHabit(series) || series.project_id || isGraduated(series)) continue
    if (done(await db.tasks.get(occurrenceId(id, date)))) continue
    const times = habitTimesOf(series, [])
    if (habitGoal(series)) {
      const rows = (await db.habitTallies.where('series_id').equals(id).toArray()).filter((t) => !t.deleted_at && t.date === date && t.count > 0)
      if (rows.length < 2 || rows.reduce((sum, t) => sum + t.count, 0) < habitGoal(series)) continue
    } else if (hasInstances(series, times)) {
      const rows = await db.habitInstances.where('series_id').equals(id).toArray()
      if (!dayInstances(id, date, times, rows).every((i) => i.state === 'done' || i.state === 'tiny')) continue
    } else continue
    const rows = await lineageRows(id)
    const log = planLog(series, rows, date, 'done', '', Date.now(), today)
    changes.push(...(Array.isArray(log) ? log : planPastDay(series, rows, date, 'done', Date.now(), today) ?? []))
  }
  return changes
}
