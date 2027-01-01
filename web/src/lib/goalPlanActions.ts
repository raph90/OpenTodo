// Planning on a goal's plan (fork change goal-plans, design D2-D4, D6): put a habit
// check-in, an activity or a task on a day, move it, or take it off. Each is one
// undoable batch of ordinary task writes, so a planned item is a task like any other
// on Today, the Calendar and Habits.
import { applyBatch } from './undo'
import { planReopen, toProposed } from './bulk'
import { db, type AssistantUndo } from './db'
import { logicalToday } from './dates'
import { nameId, occurrenceId } from './ids'
import { habitRule, isAvoidHabit, scheduled } from './habits'
import { getDeviceId, planTask, trackingStops, type Change } from './ops'
import { occurrenceFields, isOccurrenceRecord } from './recurring'
import { freedBy, usedUpBy } from './planRevive'
import { taskActivityEdit } from './activityLinks'
import { completeUndoable } from './undoActions'
import { withTallyLock } from './tallyLock'
import { t } from './i18n'
import { dayChoiceFor, type DayChoice } from './habitLog'
import type { Due, Task } from './types'
import { onPlanOf, planGoals, withGoal, withoutGoal } from './goalPlan'

export type PlanSource = { kind: 'habit' | 'activity' | 'task'; id: string }

export interface PlanResult {
  /** The planned task's id. */
  id: string
  entry: { id: string } | null
  label: string
}

async function commit(changes: Change[], label: string, tallyLocked = false): Promise<AssistantUndo | null> {
  await getDeviceId()
  return applyBatch(await toProposed(changes), { source: 'action', label, ...(tallyLocked ? { tallyLocked: true } : {}) })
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
    const planned = await plannedActivityDays(row)
    for (const date of days) {
      // A day the plan already gave this activity, for this goal or another, keeps its one task (goal-plan-goals).
      const existing = planned.get(date)
      if (existing) {
        first ??= existing.id
        if (!onPlanOf(existing, goalId)) changes.push({ entity: 'task', entityId: existing.id, patch: withGoal(existing, goalId) })
        continue
      }
      // D3: a task named as the activity, due that day, that logs it when completed.
      const task = await planTask({ title: row.title, project_id: null, due: { date } })
      first ??= task.id
      changes.push(
        { entity: 'task', entityId: task.id, patch: { ...task.change.patch, plan_goal_id: goalId } },
        // Named for the plan, so removing it knows the plan made this task (an existing task's own link is named otherwise).
        taskActivityEdit(task.id, row.id, userId, planLinkId(task.id)),
      )
    }
  } else {
    if (row.completed_at) return null
    const [day, ...rest] = days
    first = row.id
    if (!(onPlanOf(row, goalId) && row.due?.date === day)) changes.push({ entity: 'task', entityId: row.id, patch: { due: dueOn(day, row.due), ...withGoal(row, goalId) } })
    // The other days get a copy of the task each (goal-plan-days): its title, notes, project,
    // section, labels and priority. A day that already holds an open copy on this plan (the
    // same title in the same project) is left as it is, so planning the same batch twice adds nothing.
    const sameProject = row.project_id ? db.tasks.where('project_id').equals(row.project_id) : db.tasks.toCollection()
    const held = new Set((await sameProject.filter((x) => x.id !== row.id && !x.deleted_at && !x.completed_at && (x.project_id ?? null) === (row.project_id ?? null)
      && x.title === row.title && onPlanOf(x, goalId) && !!x.due?.date).toArray()).map((x) => x.due!.date))
    for (const date of rest) {
      if (held.has(date)) continue
      const copy = await planTask({
        title: row.title, description: row.description, project_id: row.project_id, section_id: row.section_id ?? null,
        labels: row.labels, priority: row.priority, estimate_minutes: row.estimate_minutes ?? null, due: dueOn(date, row.due),
      })
      const patch: Record<string, unknown> = { ...copy.change.patch, plan_goal_id: goalId }
      // The rich notes too, as any copy keeps them (formatting, drawings, embeds).
      if (row.notes_doc) patch.notes_doc = row.notes_doc
      if (row.workspace_id) patch.workspace_id = row.workspace_id
      changes.push({ entity: 'task', entityId: copy.id, patch })
    }
  }
  if (!changes.length) return first ? { id: first, entry: null, label } : null
  return { id: first ?? row.id, entry: await commit(changes, label), label }
}

/** The open tasks a plan made for an activity, by their day, on any goal's plan. */
async function plannedActivityDays(activity: Task): Promise<Map<string, Task>> {
  const links = await db.effects.filter((e) => !e.deleted_at && e.source_kind === 'task' && e.target_kind === 'activity' && e.target_id === activity.id && e.id === planLinkId(e.source_id)).toArray()
  const out = new Map<string, Task>()
  for (const x of await db.tasks.bulkGet(links.map((l) => l.source_id))) {
    if (x && !x.deleted_at && planGoals(x).length && x.due?.date) out.set(x.due.date, x)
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
  // A habit's check-in: its circle sets the whole day as the menu does, instances and tallies with it (PR 193 review).
  const series = task && isOccurrenceRecord(task) && task.series_id ? await db.tasks.get(task.series_id) : undefined
  if (series?.habit) {
    const choice = isAvoidHabit(series) ? (task?.completed_at ? 'clear' : 'slipped') : (opts.done ?? true) ? 'done' : 'clear'
    return (await setPlannedDay(taskId, choice, opts)) ?? { entry: null, label: '' }
  }
  // A skipped or failed check-in is completed in one step: done, the skip and the failure cleared.
  if (task?.completed_at && (task.skipped || task.failed) && (opts.done ?? true)) {
    const label = t('Completed {title}', { title: task.title })
    const entry = await commit([{ entity: 'task', entityId: taskId, patch: { completed_at: opts.now ?? Date.now(), skipped: false, failed: false } }], label)
    return { entry, label }
  }
  return completeUndoable(taskId, opts.done ?? true, { now: opts.now, today: opts.today })
}

/**
 * Set a planned check-in's day from the plan (goal-plan-check-ins): Done, Tiny version,
 * Skipped, Failed or Slipped, or `clear` to reopen it, as one undoable change to that day's
 * record, as Habits writes a day. The record stays on the plan when it is reopened. Done and
 * Tiny version on an open check-in, and reopening a done one, go through the tick, so a habit
 * linked to an activity logs it (and takes it back) as a tick does.
 */
/** `also`: changes that go with the day's choice in its batch (Check in's moved entries of today). */
export function setPlannedDay(taskId: string, choice: DayChoice, opts: { now?: number; today?: string; also?: Change[] } = {}) {
  // Read, plan and write the day under one tally lock, as setPastDay does: a Clear running
  // at the same time would otherwise undo the instances this step planned around (PR 192 review).
  return withTallyLock(() => setPlannedDayNow(taskId, choice, opts))
}

async function setPlannedDayNow(taskId: string, choice: DayChoice, opts: { now?: number; today?: string; also?: Change[] }) {
  const task = await db.tasks.get(taskId)
  if (!task || task.deleted_at) return null
  const series = task.series_id ? await db.tasks.get(task.series_id) : undefined
  if (series) {
    const outcome = dayChoiceFor(series, choice)
    if (!outcome) return null
    choice = outcome
  }
  const now = opts.now ?? Date.now()
  const kept = !!task.completed_at && !task.skipped
  const tiny = choice === 'tiny'
  if (choice === 'clear') return reopenPlannedNow(task, kept && !task.slipped, now, opts.today ?? logicalToday())
  // A habit with several times a day: the day's instances follow the whole-day choice, as on Habits.
  const date = task.occurrence_date ?? task.due?.date
  if (series && isAvoidHabit(series) && date && date > (opts.today ?? logicalToday())) return null
  const extra = task.series_id && date ? await (await import('./habitActions')).dayChoiceExtras(task.series_id, date, choice, now) : []
  if ((choice === 'done' || tiny) && !task.completed_at) return completeUndoable(taskId, true, { now, today: opts.today, tiny, extra, tallyLocked: true })
  const patch = { completed_at: task.completed_at ?? now, skipped: choice === 'skipped' || choice === 'failed', failed: choice === 'failed', tiny, slipped: choice === 'slipped' }
  const label = choice === 'failed' ? t('Marked {title} as failed', { title: task.title })
      : choice === 'skipped' ? t('Skipped {title}', { title: task.title })
        : choice === 'slipped' ? t('Marked {title} as slipped', { title: task.title })
          : t('Completed {title}', { title: task.title })
  // Closing an open record ends the person's running timer on it, as a tick does (PR 193 review).
  const stops = task.completed_at ? [] : await trackingStops(taskId, now)
  // Done turned Skipped or Failed frees a repetition repair may have used up: the habit reopens (PR 192 review).
  const freed = await freedBy(task, { ...task, ...patch }, opts.today ?? logicalToday())
  const revive: Change[] = freed ? [{ entity: 'task', entityId: freed, patch: { completed_at: null } }] : []
  return { entry: await commit([{ entity: 'task', entityId: taskId, patch }, ...extra, ...stops, ...revive, ...(opts.also ?? [])], label, true), label }
}

/**
 * Reopen a planned check-in, kept on the plan: a done one as its tick reopens it (planReopen,
 * so a linked activity's log goes too), the day's state flags reset, and the day's instances
 * and an amount habit's tallies taken back as Clear on Habits does, in one undoable batch;
 * the caller holds the tally lock (PR 192 review).
 */
async function reopenPlannedNow(task: Task, ticked: boolean, now: number, today: string) {
  const { applyChanges, reopenDayExtras } = await import('./habitActions')
  const reset = { completed_at: null, skipped: false, failed: false, tiny: false, slipped: false }
  const own = ticked ? planReopen([task]) : [{ entity: 'task' as const, entityId: task.id, patch: {} }]
  const mine = own.find((c) => c.entity === 'task' && c.entityId === task.id)
  if (mine) Object.assign(mine.patch, reset)
  else own.push({ entity: 'task', entityId: task.id, patch: reset })
  const date = task.occurrence_date ?? task.due?.date
  const extras = task.series_id && date ? await reopenDayExtras(task.series_id, date, now) : []
  const revived = task.completed_at ? await usedUpBy(task, task.completed_at, today) : null
  if (revived) extras.push({ entity: 'task', entityId: revived, patch: { completed_at: null } })
  const label = t('Reopened {title}', { title: task.title })
  const r = await applyChanges([...own, ...extras], label, { tallyLocked: true })
  return { entry: r?.entry ?? null, label }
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
    // The new day's check-in keeps every goal the old one was planned for, and the goals the
    // new day was already planned for stay (goal-plan-goals).
    const there = await db.tasks.get(next.id)
    const union = [...new Set([...(there && !there.deleted_at ? planGoals(there) : []), ...planGoals(task)])]
    const goals = { plan_goal_id: union[0], plan_goal_ids: union.slice(1) }
    const changes = [...(await unplanChanges(task, now)), ...next.changes.map((c) => ({ ...c, patch: { ...c.patch, ...goals } }))]
    return { id: next.id, entry: await commit(changes, label), label }
  }
  return { id: taskId, entry: await commit([{ entity: 'task', entityId: taskId, patch: { due: dueOn(date, task.due) } }], label), label }
}


/**
 * Put a linked task, or a task from a time sector, on a day (goal-plan-linked-items D5, D7):
 * its due date changes and nothing else, so its sector stays and it joins no plan.
 */
export async function setTaskDay(taskId: string, date: string): Promise<PlanResult | null> {
  const task = await db.tasks.get(taskId)
  if (!task || task.deleted_at || task.due?.date === date) return null
  const label = t('Moved {title}', { title: task.title })
  return { id: taskId, entry: await commit([{ entity: 'task', entityId: taskId, patch: { due: dueOn(date, task.due) } }], label), label }
}

/**
 * Set the day of a linked habit that has no record for it yet (goal-plan-linked-items D4), as
 * Habits writes a day: the record is written then.
 */
export async function setLinkedDay(seriesId: string, date: string, choice: DayChoice, today = logicalToday()): Promise<{ entry: AssistantUndo | null; label: string } | null> {
  // A finite habit's last day completed on the series, with no record: clearing it reopens the habit (PR 202 review).
  if (choice === 'clear') {
    const series = await db.tasks.get(seriesId)
    const record = await db.tasks.get(occurrenceId(seriesId, date))
    if (series?.completed_at && series.due?.date === date && (!record || record.deleted_at)) {
      const r = await completeUndoable(seriesId, false, { today })
      return { entry: r.entry ?? null, label: r.label }
    }
  }
  const { setPastDay } = await import('./habitActions')
  const r = await setPastDay(seriesId, date, choice, Date.now(), today)
  return r ? { entry: r.entry ?? null, label: r.label ?? '' } : null
}
