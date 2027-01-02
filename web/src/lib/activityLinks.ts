import Dexie from 'dexie'
import { isOpenActivity, servingOf } from './activities'
import type { ProposedChange } from './assistantTypes'
import { logicalDay, logicalToday } from './dates'
import { db, tableOf } from './db'
import { activityRestore, planAmount, tallyId } from './habitAmounts'
import { dayInstances, planInstance } from './habitInstances'
import { movedEntries, planLog, planPastDay } from './habitLog'
import { ACTIVITY_CHECK_IN, amountsOf, habitGoal, isAvoidHabit, isGraduated, isOpenHabit, pieceFor } from './habits'
import { habitTimesOf, hasInstances } from './habitTimes'
import { hlcNow, wins } from './hlc'
import { nameId, occurrenceId } from './ids'
import { lineageRows } from './lineageRows'
import { latestTallies } from './linkedActivities'
import type { Change } from './ops'
import { canEditTask, membershipMap } from './sharing'
import { withTallyLock } from './tallyLock'
import type { Effect, HabitTally, Op, Task } from './types'

export type ActivityEdit = { id: string; reverse: boolean | null }

// tallyId already includes the habit and date. All tasks fill the same remaining amount.
export const TASK_CHECK_IN = 'check-in:day'

function servingSource(row: Pick<HabitTally, 'device' | 'date'>) {
  const moved = /^moved:(\d{4}-\d\d-\d\d):((?:task|habit):.+)$/.exec(row.device)
  return moved ? { date: moved[1], device: moved[2] } : { date: row.date, device: row.device }
}

export function movedServings(activity: string, date: string, device: string) {
  return db.habitTallies.where('series_id').equals(activity)
    .filter((t) => t.device === `moved:${date}:${device}` && !t.deleted_at).toArray()
}

// A move changes the live row, but the original row still owns the completion clock.
export async function servingIsLive(row: HabitTally) {
  return !row.deleted_at || (!!row.date && (await movedServings(row.series_id, row.date, row.device)).length > 0)
}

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

/** Undo must leave the shared day in place while another linked task still supplies it. */
export async function sharedCheckIns(activity: string, date: string, reversing: ReadonlySet<string>) {
  const shared: string[] = []
  for (const id of await checkInTargets(activity)) {
    if (await hasOtherTaskServing(id, date, reversing)) shared.push(id)
  }
  return shared
}

async function hasOtherTaskServing(habit: string, date: string, reversing: ReadonlySet<string>) {
  const links = await db.effects.where('source_id').equals(habit).toArray()
  for (const e of links) {
    if (!active(e) || e.trigger !== 'check_in') continue
    const other = await db.habitTallies.where('series_id').equals(e.target_id).filter((row) => {
      const source = servingSource(row)
      return source.date === date && !row.deleted_at && source.device.startsWith('task:')
        && !reversing.has(tallyId(row.series_id, date, source.device)) && row._clock.created_at?.ts >= e.created_at
    }).first()
    if (other) return true
  }
  return false
}

// A slip of an avoidance habit is a recorded day, not a serving of its linked activity (PR 193 review).
const done = (row?: Task) => !!row?.completed_at && !row.deleted_at && !row.skipped && !row.failed && !row.slipped

export type CheckInDays = Map<string, { date: string; ids: string[] }>

// The final check-in lives on the series itself. Its due date can move, but
// the original serving date and completion clock still identify its owners.
export async function checkInPeers(row: Task, date: string) {
  const current = row._clock.completed_at
  if (!done(row) || !current) return []
  const candidates = await db.assistantUndo.filter((e) => !e.undone_at && !!e.checkIns?.some((g) => g.day === row.id)
    && e.clocks.some((c) => c.entity === 'task' && c.entityId === row.id && c.field === 'completed_at'
      && c.ts === current.ts && c.device === current.device)).toArray()
  const peers = []
  for (const entry of candidates) {
    const group = entry.checkIns!.find((g) => g.day === row.id)!
    if (!group.date) {
      const serving = entry.servings?.find((s) => s.days.includes(row.id))
      group.date = row.occurrence_date ?? (serving && (await db.habitTallies.get(serving.id))?.date) ?? undefined
    }
    if (group.date === date) peers.push(entry)
  }
  return peers
}

async function checkInTargets(activity: string) {
  const links = await db.effects.where('target_id').equals(activity).toArray()
  return new Set(links.filter((e) => active(e) && e.trigger === 'check_in').map((e) => e.source_id))
}

// Capture links once. Confirmation and refresh must not reinterpret reviewed
// writes using a link that was disabled or redirected after the preview.
export async function captureCheckIns(changes: ProposedChange[], allowed?: TaskScope) {
  if (!changes.some((c) => c.entity === 'habit_tally' && !c.reviewedDays)) return changes
  const result = [...changes]
  const instances = new Map<string, string[]>()
  for (const c of changes) {
    if (c.entity !== 'habit_instance') continue
    // A moved instance can stand in for a new time without changing its ID.
    const row = { ...await db.habitInstances.get(c.entityId), ...c.patch }
    const key = `${row.date}:${row.series_id}`
    instances.set(key, [...(instances.get(key) ?? []), c.entityId])
  }
  for (const [index, change] of changes.entries()) {
    const { entity, patch } = change
    const { device, series_id: activity, date } = patch
    if (change.reviewedDays || entity !== 'habit_tally' || typeof device !== 'string'
      || typeof activity !== 'string' || typeof date !== 'string' || patch.deleted_at) continue
    // A direct contribution names the habit piece, even when another log already advanced it.
    if (device.startsWith(ACTIVITY_CHECK_IN)) {
      const record = occurrenceId(activity, date)
      const ids = changes.filter((c) => c.entity === 'task' && (c.entityId === record || c.entityId === activity))
      const day = ids.find((c) => c.patch.completed_at)?.entityId ?? record
      result[index] = { ...change, reviewedDays: [{ day, ids: ids.map((c) => c.entityId) }] }
      continue
    }
    if (!device.startsWith('task:')) continue
    const reviewedDays: NonNullable<ProposedChange['reviewedDays']> = []
    result[index] = { ...change, reviewedDays }
    for (const id of await checkInTargets(activity)) {
      const key = `${date}:${id}`
      const series = await db.tasks.get(id)
      if (!series || (allowed && !allowed(series))) continue
      const lineage = await lineageRows(id)
      const rows = allowed ? lineage.filter(allowed) : lineage
      const piece = pieceFor(series, rows, date)
      const record = occurrenceId(piece.id, date)
      const completion = changes.find((c) => c.entity === 'task' && (c.entityId === record || c.entityId === id) && c.patch.completed_at)
      if (!completion) {
        const day = (await checkInPeers(series, date)).length ? series : await db.tasks.get(record)
        if (day && done(day) && (!allowed || allowed(day))) reviewedDays.push({ day: day.id, ids: [] })
        continue
      }
      const ids = new Set([id, record, tallyId(piece.id, date, TASK_CHECK_IN), ...(instances.get(key) ?? [])])
      // Undo the moved entries with the shared day, not with its first contributor.
      const moved = new Set(movedEntries(rows, date, record).map((x) => x.id))
      const group = changes.filter((c) => ids.has(c.entityId) || (c.entity === 'task' && c.patch.deleted_at && moved.has(c.entityId)))
      reviewedDays.push({ day: completion.entityId, ids: group.map((c) => c.entityId) })
    }
  }
  return result
}

export function reviewedCheckIns(changes: ProposedChange[]): CheckInDays {
  const days: CheckInDays = new Map()
  const accepted = new Set(changes.map((c) => c.entityId))
  for (const change of changes) {
    const date = change.patch.date
    if (typeof date !== 'string') continue
    for (const { day, ids } of change.reviewedDays ?? []) {
      // A proposed completion left unchecked is not an already completed day.
      if (ids.length && !accepted.has(day)) continue
      days.set(day, { date, ids: ids.filter((id) => accepted.has(id)) })
    }
  }
  return days
}

export type TaskScope = (task: Task) => boolean

/** `settled`, when given, collects the habits this settles. */
export async function checkLinkedHabits(activity: string, date: string, today: string, now: number, device: string, seen = new Set<string>(), allowed?: TaskScope, settled?: Set<string>) {
  const changes: Change[] = []
  for (const id of await checkInTargets(activity)) {
    if (seen.has(id)) continue
    seen.add(id)
    const series = await db.tasks.get(id)
    if (!series || (allowed && !allowed(series)) || isGraduated(series) || !canEditTask(series, await membershipMap())) continue
    if (!isOpenHabit(series) || isAvoidHabit(series)) continue
    const lineage = await lineageRows(id)
    const rows = allowed ? lineage.filter(allowed) : lineage
    const piece = pieceFor(series, rows, date)
    const day = occurrenceId(piece.id, date)
    if (allowed) {
      const existing = await db.tasks.get(day)
      if (existing && !allowed(existing)) continue
    }
    const kept = done(rows.find((r) => r.id === day))
    const goal = habitGoal(series)
    if (kept && (!goal || !device.startsWith(ACTIVITY_CHECK_IN))) continue
    const before = changes.length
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
    if (changes.length > before) settled?.add(id)
  }
  return changes
}

export function taskActivityEdit(taskId: string, activityId: string | null, userId: string, existing?: string): Change {
  const now = Date.now()
  return { entity: 'effect', entityId: existing ?? nameId('task-activity', `${userId}:${taskId}`), patch: activityId ? {
    source_kind: 'task', source_id: taskId, target_kind: 'activity', target_id: activityId, created_at: now, deleted_at: null,
  } : { deleted_at: now } }
}

function retractServings(rows: HabitTally[], now: number): Change[] {
  // A clear must also beat a move whose replacement has not arrived yet.
  return latestTallies(rows).map((row) => ({ entity: 'habit_tally', entityId: row.id,
    patch: { deleted_at: now, log_revision: Math.max(hlcNow(), (row.log_revision ?? 0) + 1) } }))
}

async function serving(link: Effect, date: string, complete: boolean, now: number, device: string): Promise<Change[]> {
  const entityId = tallyId(link.target_id, date, device)
  const row = await db.habitTallies.get(entityId)
  if (!complete) {
    const moved = await db.habitTallies.where('series_id').equals(link.target_id)
      .filter((t) => t.device === `moved:${date}:${device}`).toArray()
    if (row) moved.push(row)
    return retractServings(moved, now)
  }
  if (row && !row.deleted_at) return []
  const activity = await db.tasks.get(link.target_id)
  if (!activity || activity.project_id || !isOpenActivity(activity)) return []
  return [{ entity: 'habit_tally', entityId, patch: { series_id: activity.id, date, device,
    count: servingOf(activity), created_at: now, deleted_at: null, ...(row ? { log_revision: hlcNow() } : {}) } }]
}

// Reverse check-ins read the current tally. Keep the lock through the write, not
// just the read. An outer IndexedDB write transaction already serializes access.
export function withCompletionLock<T>(changes: Change[], commit: () => Promise<T>) {
  return !Dexie.currentTransaction && changes.some((c) => c.entity === 'task' && c.patch.completed_at)
    ? withTallyLock(commit) : commit()
}

// Expand once, before computing the inverse. Never treat a generated check-in as a new action.
export async function linkedChanges(changes: ProposedChange[], targets?: Effect[], allowed?: TaskScope) {
  const extra: Change[] = []
  const checked = new Set<string>()
  // Links written in the same batch count too: a task created done with its activity (quick add's Log a win and `&name`, fork: plan-activities).
  const pending = changes.filter((c) => c.entity === 'effect' && typeof c.patch.source_id === 'string').map((c) => ({ id: c.entityId, ...c.patch }) as Effect)
  for (const { entity, entityId, patch } of changes) {
    if (entity !== 'task' || !('completed_at' in patch || 'deleted_at' in patch || 'skipped' in patch)) continue
    const before = await db.tasks.get(entityId)
    const after = { ...before, ...patch, id: entityId } as Task
    if (done(before) === done(after)) continue
    const source = after.series_id ?? entityId
    const stored = targets ? targets.filter((e) => e.source_id === source) : await db.effects.where('source_id').equals(source).toArray()
    const fresh = pending.filter((e) => e.source_id === source)
    const links = fresh.length ? [...stored.filter((e) => !fresh.some((f) => f.id === e.id)), ...fresh] : stored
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
        const entries = await db.habitTallies.filter((row) => servingSource(row).device === key).toArray()
        extra.push(...retractServings(entries, now))
      } else if (!e.deleted_at) {
        const day = logicalDay(after.completed_at!)
        const log = await serving(e, day, true, after.completed_at!, key)
        if (!log.length) continue
        extra.push(...log, ...await checkLinkedHabits(e.target_id, day, day, now, TASK_CHECK_IN, checked, allowed))
      }
    }
  }
  if (!extra.length) return changes
  const result = [...changes]
  for (const c of extra) result.push(await tableOf(c.entity).get(c.entityId) ? c : { ...c, create: true })
  return result
}

// Tally dates are immutable. A newer serving can arrive before its source completion.
async function staleTaskEntries(ids: Set<string>, activities: Set<string>): Promise<Change[]> {
  if (!ids.size) return []
  const tasks = new Map<string, Task>()
  for (const task of await db.tasks.bulkGet([...ids])) {
    if (task?._clock.completed_at) tasks.set(`task:${task.id}`, task)
  }
  const sources = [...tasks.values()].map((t) => t.series_id ?? t.id)
  for (const link of await db.effects.where('source_id').anyOf(sources).toArray()) {
    if (link.source_kind === 'task' && link.target_kind === 'activity') activities.add(link.target_id)
  }
  const changes: Change[] = []
  const rows = (await db.habitTallies.where('series_id').anyOf([...activities]).toArray())
    .filter((t) => !t.deleted_at && t.date && t.id === tallyId(t.series_id, t.date, t.device))
    .map((t) => ({ ...t, device: servingSource(t).device })).filter((t) => tasks.has(t.device))
  const winners = new Set(rows.filter((t) => t.created_at === tasks.get(t.device)?.completed_at).map((t) => t.device))
  for (const row of rows) {
    const task = tasks.get(row.device)
    const created = row._clock.created_at
    if (!task || !created) continue
    if (task.completed_at && !winners.has(row.device)) continue
    if (wins(created.ts, created.device, task._clock.completed_at) || row.created_at === task.completed_at) continue
    changes.push({ entity: 'habit_tally', entityId: row.id, patch: { deleted_at: Date.now() } })
  }
  return changes
}

export type LinkTouch = Pick<Op, 'entity' | 'entityId'>

export function linkTouches(ops: Op[]): LinkTouch[] {
  const touched = new Map<string, LinkTouch>()
  for (const { entity, entityId, field } of ops) {
    if (entity === 'habit_tally' || entity === 'habit_instance' || (entity === 'task' && field === 'completed_at')) {
      touched.set(`${entity}:${entityId}`, { entity, entityId })
    }
  }
  return [...touched.values()]
}

type Clock = { ts: number; device: string }
const sameWrite = (a?: Clock, b?: Clock) => !!a && a.ts === b?.ts && a.device === b.device

/** A remote owner or a sync repair may have supplied the completion. Never clear a later hand edit. */
export async function withdrawActivityDay(id: string, record: Task, contributions: HabitTally[]) {
  const clock = record._clock.completed_at
  if (!done(record)) return []
  // A local inverse may belong to the losing writer, or have expired altogether.
  const before = contributions.find((t) => sameWrite(clock, t._clock.activity_restore))?.activity_restore
  if (!before) return []
  const series = await db.tasks.get(id)
  if (!series || !isOpenHabit(series) || !habitGoal(series)) return []
  const changes: Change[] = []
  const restore = (row: Task, original: Record<string, unknown>, fields: string[]) => {
    const patch: Record<string, unknown> = {}
    for (const field of fields) {
      if (field in original && sameWrite(clock, row._clock[field])) patch[field] = original[field]
    }
    if (Object.keys(patch).length) changes.push({ entity: 'task', entityId: row.id, patch })
  }
  restore(record, before.record ?? { completed_at: null, skipped: true, deleted_at: Date.now() },
    ['due', 'completed_at', 'skipped', 'tiny', 'failed', 'deleted_at'])
  if (before.advanced) restore(series, { due: before.due, start: before.start, deadline: before.deadline }, ['due', 'start', 'deadline'])
  return changes
}

async function replayActivityDay(series: Task, record: Task | undefined, survivor: HabitTally, date: string, today: string): Promise<Change[]> {
  const lineage = await lineageRows(series.id)
  const before = survivor.activity_restore
  const undo = record?._clock.completed_at
  // Treating a backfill as "today" would advance an overdue series. Replay
  // only the move that Undo reversed, leaving later reschedules alone.
  const advance = before?.advanced && sameWrite(series._clock.due, undo) && series.due?.date === before.due?.date
  const log = record && before && !advance
    ? planPastDay(series, lineage, date, 'done', survivor.created_at, today)
    : planLog(series, lineage, date, 'done', '', survivor.created_at, advance ? date : today)
  if (!Array.isArray(log)) return []
  const move = log.find((c) => c.entity === 'task' && c.entityId === series.id)
  if (advance && move) {
    for (const field of ['start', 'deadline']) if (!sameWrite(series._clock[field], undo)) delete move.patch[field]
  }
  return [...log, { entity: 'habit_tally', entityId: survivor.id,
    patch: { created_at: survivor.created_at, activity_restore: activityRestore(series, record, log) } }]
}

// Two offline devices can each finish part of a day without either writing its occurrence.
export async function mergedHabitDays(ops: LinkTouch[], reversal?: { batch: Change[]; stale: Set<string> }): Promise<Change[]> {
  // Undo and Redo plan against the pending values so corrections join the same write.
  const pending = new Map<string, Change['patch']>()
  for (const c of reversal?.batch ?? []) {
    const key = `${c.entity}:${c.entityId}`
    pending.set(key, { ...pending.get(key), ...c.patch })
  }
  const ids = (kind: LinkTouch['entity']) => ops.filter((o) => o.entity === kind).map((o) => o.entityId)
  const tasks = new Set(ids('task'))
  const activities = new Set<string>()
  const days = new Map<string, { id: string; date: string; ts: number }>()
  const today = logicalToday()
  const tallies = await db.habitTallies.bulkGet(ids('habit_tally'))
  const instances = await db.habitInstances.bulkGet(ids('habit_instance'))
  for (const row of [...tallies, ...instances]) {
    if (!row?.date || !row.series_id) continue
    if (reversal && 'device' in row && /^(moved|task|habit|check-in):/.test(row.device)) continue
    const source = 'device' in row ? servingSource(row) : null
    if (source?.device.startsWith('task:')) {
      tasks.add(source.device.slice('task:'.length))
      activities.add(row.series_id)
      continue
    }
    const date = source?.date ?? row.date
    if (date > today) continue
    const id = source?.device.startsWith('habit:') ? source.device.slice('habit:'.length) : row.series_id
    const clock = 'device' in row ? row._clock.count : row._clock.outcome
    if (!clock) continue
    const key = `${id}:${date}`
    if ((days.get(key)?.ts ?? 0) < clock.ts) days.set(key, { id, date, ts: clock.ts })
  }
  const changes = await staleTaskEntries(tasks, activities)
  const sources = new Set([...days.values()].map((day) => day.id))
  const links = (await db.effects.where('source_id').anyOf([...sources]).toArray())
    .filter((e) => e.source_kind === 'habit' && e.target_kind === 'activity')
  for (const { id, date, ts } of days.values()) {
    let targets = links.filter((e) => e.source_id === id)
    if (!targets.length) continue
    const series = await db.tasks.get(id)
    if (!series || isGraduated(series) || isAvoidHabit(series)) continue
    const nextSeries = { ...series, ...pending.get(`task:${id}`) }
    const final = (done(series) || done(nextSeries)) && series.due?.date === date && isOpenHabit({ ...series, completed_at: null })
    if (!final && !isOpenHabit(series)) continue
    if (series.project_id && await db.memberships.get(series.project_id)) continue
    const day = occurrenceId(id, date)
    const record = final ? series : await db.tasks.get(day)
    const times = habitTimesOf(series, [])
    let full: boolean
    let restore = false
    if (habitGoal(series)) {
      const rows = (await db.habitTallies.where('series_id').equals(id).toArray()).filter((t) => t.date === date)
      if (rows.length < 2) continue
      const live = rows.map((t) => ({ ...t, ...pending.get(`habit_tally:${t.id}`) })).filter((t) => !t.deleted_at && t.count > 0)
      // Pending values, with duplicate activity fills counted once (amountsOf).
      full = (amountsOf(new Set([id]), live).get(date) ?? 0) >= habitGoal(series)
      const contributions = rows.filter((t) => t.device.startsWith(ACTIVITY_CHECK_IN))
      const surviving = contributions.filter((t) => !t.deleted_at && t.count > 0)
      const survivor = surviving.find((t) => t.activity_restore) ?? surviving[0]
      if (!full && record && contributions.length && contributions.every((t) => t.deleted_at)) {
        const clear = await withdrawActivityDay(id, record, contributions)
        if (clear.length) { changes.push(...clear); continue }
      }
      // A direct fill is not an independent habit check-in. Respect the same
      // schedule as the original action and never echo a serving on repair.
      const needsFill = full && survivor && !done(record) &&
        live.filter((t) => !t.device.startsWith(ACTIVITY_CHECK_IN)).reduce((sum, t) => sum + t.count, 0) < habitGoal(series)
      if (needsFill) {
        const undone = record && contributions.some((t) => t.deleted_at && sameWrite(t._clock.deleted_at, record._clock.completed_at))
        if (record && !undone) continue
        changes.push(...await replayActivityDay(series, record, survivor, date, today))
        continue
      }
      // One device may now hold the full amount after another withdrew its step.
      restore = full && live.length === 1
    } else if (hasInstances(series, times)) {
      const rows = await db.habitInstances.where('series_id').equals(id).toArray()
      const projected = rows.map((r) => ({ ...r, ...pending.get(`habit_instance:${r.id}`) }))
      full = dayInstances(id, date, times, projected).every((i) => i.state === 'done' || i.state === 'tiny')
    } else continue
    const projected = final ? nextSeries : record && { ...record, ...pending.get(`task:${day}`) }
    if (full === done(projected) || (record?.skipped && !record.deleted_at)) continue
    if (reversal && full === done(record)) {
      // Progress now agrees with the stored day, not with the old inverse.
      // Keep both its schedule and its serving out of this reversal and Redo.
      reversal.stale.add(id)
      reversal.stale.add(day)
      for (const t of tallies) {
        if (!t) continue
        const source = servingSource(t)
        if (source.device === `habit:${id}` && source.date === date) reversal.stale.add(t.id)
      }
      continue
    }
    if (full) {
      targets = targets.filter((e) => active(e) && e.created_at <= ts)
      if (!targets.length) continue
    }
    if (!full || restore) {
      // Match the writes that completed or cleared the day. A reverse check-in
      // has no serving to restore, and a link added later must not backfill.
      if (restore && (!record?.deleted_at || !record.completed_at)) continue
      const clock = restore ? record?._clock.deleted_at : record?._clock.completed_at
      const entries = await db.habitTallies.bulkGet(targets.map((e) => tallyId(e.target_id, date, `habit:${id}`)))
      const owned: Effect[] = []
      for (const [i, target] of targets.entries()) {
        const t = entries[i]
        if (!t) continue
        const written = restore ? t._clock.deleted_at : t._clock.created_at
        if (!clock || written?.ts !== clock.ts || written.device !== clock.device) continue
        if (restore ? t.deleted_at : await servingIsLive(t)) owned.push(target)
      }
      targets = owned
    }
    if (!full) {
      if (!targets.length) continue
      const clear: Change[] | null = final ? [{ entity: 'task', entityId: id, patch: { completed_at: null } }]
        : planPastDay(series, await lineageRows(id), date, 'clear', Date.now(), today)
      if (clear) changes.push(...await linkedChanges(clear, targets))
      continue
    }
    const rows = await lineageRows(id)
    // A regular check-in rolls an overdue occurrence to today, not the day that synced.
    const log = date === today && planLog(series, rows, date, 'done', '', Date.now(), today)
    const checkIn = Array.isArray(log) ? log : planPastDay(series, rows, date, 'done', Date.now(), today)
    if (checkIn) changes.push(...await linkedChanges(checkIn, targets))
  }
  return changes
}
