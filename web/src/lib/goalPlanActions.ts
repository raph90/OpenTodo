// Planning on a goal's plan (fork change goal-plans, design D2-D4, D6): put a habit
// check-in, an activity or a task on a day, move it, or take it off. Each is one
// undoable batch of ordinary task writes, so a planned item is a task like any other
// on Today, the Calendar and Habits.
import { applyBatch } from './undo'
import { toProposed } from './bulk'
import { db } from './db'
import { logicalToday } from './dates'
import { nameId, occurrenceId } from './ids'
import { habitRule, scheduled } from './habits'
import { getDeviceId, planTask, type Change } from './ops'
import { occurrenceFields, isOccurrenceRecord } from './recurring'
import { taskActivityEdit } from './activityLinks'
import { completeUndoable } from './undoActions'
import { t } from './i18n'
import type { Due, Task } from './types'
import { onPlanOf, planGoals, withGoal, withoutGoal } from './goalPlan'

export type PlanSource = { kind: 'habit' | 'activity' | 'task'; id: string }

export interface PlanResult {
  /** The planned task's id. */
  id: string
  entry: { id: string } | null
  label: string
}

async function commit(changes: Change[], label: string): Promise<{ id: string } | null> {
  await getDeviceId()
  return applyBatch(await toProposed(changes), { source: 'action', label })
}

/** A due on `date`, keeping the time (and zone) of `from` when it has one. */
function dueOn(date: string, from?: Due | null): Due {
  return from?.time ? { ...from, date } : { date }
}

/**
 * The changes that put a habit's check-in on `date` on the plan (D2): that day's
 * occurrence record, written when the day has none, tagged with the goal.
 */
async function checkInChanges(series: Task, goalId: string, date: string, now: number, today: string): Promise<{ id: string; changes: Change[] }> {
  const id = occurrenceId(series.id, date)
  const row = await db.tasks.get(id)
  if (row && !row.deleted_at) {
    // The Calendar may have moved this day's record elsewhere: planning it on its day brings it back.
    const back = row.due?.date !== date ? { due: dueOn(date, row.due) } : {}
    // Already on another goal's plan: it is on this one too (goal-plan-goals).
    return { id, changes: [{ entity: 'task', entityId: id, patch: { ...withGoal(row, goalId), ...back } }] }
  }
  const fields: Record<string, unknown> = occurrenceFields(series, date, now, today)
  // A record this device has not seen yet may be done on another: a new one writes no
  // result of its own, so the plan never reopens it (the fields' defaults read as open).
  if (!row) for (const f of ['completed_at', 'skipped', 'failed']) delete fields[f]
  // The habit's workspace, so an Inbox habit's check-in stays in it.
  if (series.workspace_id) fields.workspace_id = series.workspace_id
  return { id, changes: [{ entity: 'task', entityId: id, patch: { ...fields, due: dueOn(date, series.due), plan_goal_id: goalId } }] }
}

/** Put a habit's check-in, an activity or a task on `date` of a goal's plan. */
export async function planOnDay(goalId: string, source: PlanSource, date: string, opts: { userId?: string; now?: number; today?: string } = {}): Promise<PlanResult | null> {
  return planOnDays(goalId, source, [date], opts)
}

/**
 * Put a habit's check-in, an activity or a task on each of `dates` of a goal's plan, as one
 * undoable batch (goal-plan-days). A day that already has it on this plan is left as it is.
 * A task goes on the first day and a copy of it on each of the others; an activity is a
 * new task on each day; a habit's check-in is each day's record.
 */
export async function planOnDays(goalId: string, source: PlanSource, dates: readonly string[], opts: { userId?: string; now?: number; today?: string } = {}): Promise<PlanResult | null> {
  const now = opts.now ?? Date.now()
  const today = opts.today ?? logicalToday()
  const row = await db.tasks.get(source.id)
  if (!row || row.deleted_at) return null
  const days = [...new Set(dates)].sort()
  if (!days.length) return null
  const label = days.length > 1 ? t('Planned {title} on {n} days', { title: row.title, n: days.length }) : t('Planned {title}', { title: row.title })
  const changes: Change[] = []
  let first: string | null = null
  if (source.kind === 'habit' || (source.kind === 'task' && row.recurrence)) {
    for (const date of days) {
      const record = await db.tasks.get(occurrenceId(row.id, date))
      if (record && !record.deleted_at && onPlanOf(record, goalId) && record.due?.date === date) { first ??= record.id; continue }
      const next = await checkInChanges(row, goalId, date, now, today)
      first ??= next.id
      changes.push(...next.changes)
    }
  } else if (source.kind === 'activity') {
    const userId = opts.userId ?? (((await db.meta.get('userId'))?.value as string | undefined) ?? '')
    const taken = await plannedActivityDays(goalId, row)
    for (const date of days) {
      if (taken.has(date)) continue
      // D3: a task named as the activity, due that day, that logs it when completed.
      const planned = await planTask({ title: row.title, project_id: null, due: { date } })
      first ??= planned.id
      changes.push(
        { entity: 'task', entityId: planned.id, patch: { ...planned.change.patch, plan_goal_id: goalId } },
        // Named for the plan, so removing it knows the plan made this task (an existing task's own link is named otherwise).
        taskActivityEdit(planned.id, row.id, userId, planLinkId(planned.id)),
      )
    }
  } else {
    if (row.completed_at) return null
    const [day, ...rest] = days
    first = row.id
    if (!(onPlanOf(row, goalId) && row.due?.date === day)) changes.push({ entity: 'task', entityId: row.id, patch: { due: dueOn(day, row.due), ...withGoal(row, goalId) } })
    // The other days get a copy of the task each (goal-plan-days): its title, notes, project, section, labels and priority.
    for (const date of rest) {
      const copy = await planTask({
        title: row.title, description: row.description, project_id: row.project_id, section_id: row.section_id ?? null,
        labels: row.labels, priority: row.priority, estimate_minutes: row.estimate_minutes ?? null, due: dueOn(date, row.due),
      })
      const patch: Record<string, unknown> = { ...copy.change.patch, plan_goal_id: goalId }
      if (row.workspace_id) patch.workspace_id = row.workspace_id
      changes.push({ entity: 'task', entityId: copy.id, patch })
    }
  }
  if (!changes.length) return first ? { id: first, entry: null, label } : null
  return { id: first ?? row.id, entry: await commit(changes, label), label }
}

/** The days an activity already has a task the plan made on this goal's plan. */
async function plannedActivityDays(goalId: string, activity: Task): Promise<Set<string>> {
  const links = await db.effects.filter((e) => !e.deleted_at && e.source_kind === 'task' && e.target_kind === 'activity' && e.target_id === activity.id && e.id === planLinkId(e.source_id)).toArray()
  const out = new Set<string>()
  for (const x of await db.tasks.bulkGet(links.map((l) => l.source_id))) {
    if (x && !x.deleted_at && onPlanOf(x, goalId) && x.due?.date) out.add(x.due.date)
  }
  return out
}

/**
 * Complete (or reopen) a planned item. A check-in is completed as its own record: the
 * series may already stand past its day (the plan's open record is an exception to it),
 * so going through the series' current occurrence would refuse the day.
 */
export async function completePlanned(taskId: string, opts: { done?: boolean; now?: number; today?: string } = {}) {
  const task = await db.tasks.get(taskId)
  // A skipped or failed check-in is completed in one step: done, the skip and the failure cleared.
  if (task?.completed_at && (task.skipped || task.failed) && (opts.done ?? true)) {
    const label = t('Completed {title}', { title: task.title })
    const entry = await commit([{ entity: 'task', entityId: taskId, patch: { completed_at: opts.now ?? Date.now(), skipped: false, failed: false } }], label)
    return { entry, label }
  }
  return completeUndoable(taskId, opts.done ?? true, { now: opts.now, today: opts.today })
}

/** The id of the task → activity link a planned activity's task is made with. */
const planLinkId = (taskId: string) => nameId('plan-activity', taskId)

/** Whether planning an activity made this task (its link carries the plan's id). */
async function madeByPlan(taskId: string): Promise<boolean> {
  const link = await db.effects.get(planLinkId(taskId))
  return !!link && !link.deleted_at
}

/** Whether the habit schedules a check-in on `date` anyway: unplanning leaves that day's record. */
function scheduledOn(series: Task | undefined, date: string): boolean {
  const rule = series ? habitRule(series) : null
  return !!rule && !rule.afterCompletion && scheduled(rule, series?.due?.date ?? null, date)
}

/** The changes that take a planned item off its goal's plan (D2-D4), or off one of its goals' plans (goal-plan-goals). */
async function unplanChanges(task: Task, now: number, goalId?: string): Promise<Change[]> {
  // On other goals' plans too: it stays, on theirs.
  if (goalId && planGoals(task).some((g) => g !== goalId)) return [{ entity: 'task', entityId: task.id, patch: withoutGoal(task, goalId) }]
  // An open check-in or an open planned activity was made for the plan: it goes with it.
  const record = isOccurrenceRecord(task)
  const series = record && task.series_id ? await db.tasks.get(task.series_id) : undefined
  if (!task.completed_at && ((record && !scheduledOn(series, task.occurrence_date ?? task.due?.date ?? '')) || (await madeByPlan(task.id)))) {
    // The tag goes too, so a check-in written later on that day (the same id) is not on the plan.
    return [{ entity: 'task', entityId: task.id, patch: { deleted_at: now, plan_goal_id: null, plan_goal_ids: [] } }]
  }
  return [{ entity: 'task', entityId: task.id, patch: { plan_goal_id: null, plan_goal_ids: [] } }]
}

/** Take a planned item off a goal's plan (off every plan without `goalId`). A removed item is not a miss. */
export async function unplan(taskId: string, now = Date.now(), goalId?: string): Promise<PlanResult | null> {
  const task = await db.tasks.get(taskId)
  if (!task || task.deleted_at || !task.plan_goal_id) return null
  const label = t('Removed {title} from the plan', { title: task.title })
  return { id: taskId, entry: await commit(await unplanChanges(task, now, goalId), label), label }
}

/**
 * Move a planned item to `date` (D6). A check-in is keyed by its day, so it becomes the
 * check-in of the new day and the old day's is taken off; anything else changes its due date.
 */
export async function movePlanned(taskId: string, date: string, opts: { now?: number; today?: string } = {}): Promise<PlanResult | null> {
  const now = opts.now ?? Date.now()
  const today = opts.today ?? logicalToday()
  const task = await db.tasks.get(taskId)
  if (!task || task.deleted_at || !task.plan_goal_id || task.due?.date === date) return null
  const label = t('Moved {title}', { title: task.title })
  if (isOccurrenceRecord(task) && task.series_id) {
    const series = await db.tasks.get(task.series_id)
    if (!series || series.deleted_at) return null
    const next = await checkInChanges(series, task.plan_goal_id, date, now, today)
    // The new day's check-in keeps every goal the old one was planned for (goal-plan-goals).
    const goals = { plan_goal_id: task.plan_goal_id, plan_goal_ids: task.plan_goal_ids ?? [] }
    const changes = [...(await unplanChanges(task, now)), ...next.changes.map((c) => ({ ...c, patch: { ...c.patch, ...goals } }))]
    return { id: next.id, entry: await commit(changes, label), label }
  }
  return { id: taskId, entry: await commit([{ entity: 'task', entityId: taskId, patch: { due: dueOn(date, task.due) } }], label), label }
}

