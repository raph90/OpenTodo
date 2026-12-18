import { isOpenActivity, servingOf } from './activities'
import type { ProposedChange } from './assistantTypes'
import { logicalDay, logicalToday } from './dates'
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

export async function checkLinkedHabits(activity: string, date: string, today: string, now: number, device: string, seen = new Set<string>()) {
  const changes: Change[] = []
  const links = await db.effects.where('target_id').equals(activity).toArray()
  for (const id of new Set(links.filter((e) => active(e) && e.trigger === 'check_in').map((e) => e.source_id))) {
    if (seen.has(id)) continue
    seen.add(id)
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

export function taskActivityEdit(taskId: string, activityId: string | null, userId: string, existing?: string): Change {
  const now = Date.now()
  return { entity: 'effect', entityId: existing ?? nameId('task-activity', `${userId}:${taskId}`), patch: activityId ? {
    source_kind: 'task', source_id: taskId, target_kind: 'activity', target_id: activityId, created_at: now, deleted_at: null,
  } : { deleted_at: now } }
}

async function serving(link: Effect, date: string, complete: boolean, now: number, device: string): Promise<Change[]> {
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
export async function linkedChanges(changes: ProposedChange[], device: string): Promise<ProposedChange[]> {
  const extra: Change[] = []
  const checked = new Set<string>()
  for (const { entity, entityId, patch } of changes) {
    if (entity !== 'task' || !('completed_at' in patch || 'deleted_at' in patch || 'skipped' in patch)) continue
    const before = await db.tasks.get(entityId)
    const after = { ...before, ...patch, id: entityId } as Task
    if (done(before) === done(after)) continue
    const source = after.series_id ?? entityId
    const links = await db.effects.where('source_id').equals(source).toArray()
    const now = Date.now()
    const date = after.occurrence_date ?? after.due?.date
    for (const e of links) {
      if (e.source_kind === 'habit' && e.target_kind === 'activity' && date && (!e.deleted_at || !done(after))) {
        extra.push(...await serving(e, date, done(after), now, `habit:${source}`))
      }
      if (e.source_kind !== 'task' || e.target_kind !== 'activity' || after.habit || !('completed_at' in patch)) continue
      const key = `task:${entityId}`
      if (!done(after)) {
        // The link may now point to a different activity than the original completion.
        const entries = await db.habitTallies.filter((row) => row.device === key && !row.deleted_at).toArray()
        for (const row of entries) {
          extra.push({ entity: 'habit_tally', entityId: row.id, patch: { deleted_at: now } })
        }
      } else if (!e.deleted_at) {
        const day = logicalDay(after.completed_at!)
        const log = await serving(e, day, true, after.completed_at!, key)
        if (!log.length) continue
        extra.push(...log, ...await checkLinkedHabits(e.target_id, day, day, now, device, checked))
      }
    }
  }
  if (!extra.length) return changes
  const result = [...changes]
  for (const c of extra) result.push(await tableOf(c.entity).get(c.entityId) ? c : { ...c, create: true })
  return result
}

// Tally dates are immutable. On conflicting completions keep the row matching the winning timestamp.
async function duplicateTaskEntries(activity: string, key: string): Promise<Change[]> {
  const task = await db.tasks.get(key.slice('task:'.length))
  if (!task?.completed_at) return []
  const rows = (await db.habitTallies.where('series_id').equals(activity).toArray())
    .filter((t) => !t.deleted_at && t.device === key && t.date && t.id === tallyId(activity, t.date, key))
  if (rows.length < 2) return []
  const winner = rows.find((t) => t.created_at === task.completed_at)
  if (!winner) return []
  return rows.filter((t) => t !== winner).map((t) => ({ entity: 'habit_tally', entityId: t.id, patch: { deleted_at: Date.now() } }))
}

// Two offline devices can each finish part of a day without either writing its occurrence.
export async function mergedHabitDays(ops: Op[]): Promise<Change[]> {
  const changes: Change[] = []
  const days = new Map<string, { id: string; date: string }>()
  const today = logicalToday()
  for (const op of ops) {
    if (!(op.entity === 'habit_tally' && op.field === 'count' || op.entity === 'habit_instance' && op.field === 'outcome')) continue
    const row = op.entity === 'habit_tally' ? await db.habitTallies.get(op.entityId) : await db.habitInstances.get(op.entityId)
    if (!row?.date || row.deleted_at) continue
    const id = row.series_id
    if ('device' in row && row.device.startsWith('task:')) {
      changes.push(...await duplicateTaskEntries(id, row.device))
      continue
    }
    if (row.date > today) continue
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
