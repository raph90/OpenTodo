// Goal write actions (OpenSpec change goals, design D1): every write goes
// through mutate or mutateMany (the op log), works offline, and clamps sub-goal dates in
// the same batch when a parent's dates narrow.
import { db } from './db'
import { t } from './i18n'
import { nameId, uuid } from './ids'
import { isHabitNumber, statIdOf } from './measures'
import { mutate, mutateMany, type Change } from './ops'
import type { Goal, GoalMetricEntry } from './types'

export interface GoalInput {
  title: string
  start_date: string | null
  target_date: string | null
  parent_id?: string | null
  counts_towards_parent?: boolean
  success_percent?: number | null
  /** Sync can move a child while the form still shows its original parent. */
  relationshipWeight?: { parentId: string; weight: number }
  pinned_to_today?: boolean
  color?: string
  icon?: string | null
  metric_kind?: string
  metric_start?: number | null
  metric_target?: number | null
  metric_unit?: string
  metric_direction?: string
  metric_window_weeks?: number
  /** The Average metric's settings (goal-average-metric D1). */
  metric_source?: string
  metric_habit_id?: string | null
  metric_group?: string
  metric_combine?: string
  metric_fill?: number | null
  /** The measure, stat or habit number the goal reads (measures D3). */
  metric_measure_id?: string | null
}

/** Pure planner: clamp sub-goal dates when a parent's start/target dates narrow. */
export function planSubGoalDateClamps(parentId: string, startDate: string | null, targetDate: string | null, goals: readonly Goal[]): Change[] {
  const changes: Change[] = []
  for (const child of goals) {
    if (child.deleted_at || child.parent_id !== parentId) continue
    const patch: Record<string, unknown> = {}
    let nextStart = child.start_date
    let nextTarget = child.target_date
    if (startDate && nextStart && nextStart < startDate) {
      nextStart = startDate
      patch.start_date = startDate
    }
    if (targetDate && nextTarget && nextTarget > targetDate) {
      nextTarget = targetDate
      patch.target_date = targetDate
    }
    if (nextStart && nextTarget && nextTarget < nextStart) {
      patch.target_date = nextStart
    }
    if (Object.keys(patch).length > 0) {
      changes.push({ entity: 'goal', entityId: child.id, patch })
    }
  }
  return changes
}

export async function createGoal(input: GoalInput, now = Date.now()): Promise<string> {
  const id = uuid()
  await mutateMany([{
    entity: 'goal',
    entityId: id,
    patch: {
      title: input.title.trim(),
      start_date: input.start_date,
      target_date: input.target_date,
      parent_id: input.parent_id ?? null,
      counts_towards_parent: input.counts_towards_parent ?? false,
      success_percent: input.success_percent ?? null,
      pinned_to_today: input.pinned_to_today ?? false,
      color: input.color ?? '',
      icon: input.icon ?? null,
      metric_kind: input.metric_kind ?? '',
      metric_start: input.metric_start ?? null,
      metric_target: input.metric_target ?? null,
      metric_unit: input.metric_unit ?? '',
      metric_direction: input.metric_direction ?? '',
      metric_window_weeks: input.metric_window_weeks ?? 0,
      metric_source: input.metric_source ?? '',
      metric_habit_id: input.metric_habit_id ?? null,
      metric_group: input.metric_group ?? '',
      metric_combine: input.metric_combine ?? '',
      metric_fill: input.metric_fill ?? null,
      metric_measure_id: input.metric_measure_id ?? null,
      done_at: 0,
      position: now,
      created_at: now,
      deleted_at: null,
    },
  }, ...await subgoalWeightChanges(id, input.relationshipWeight, now)])
  return id
}

export async function updateGoal(id: string, patch: Partial<GoalInput> & { done_at?: number }): Promise<void> {
  const all = await db.goals.toArray()
  const existing = all.find((g) => g.id === id)
  const nextStart = patch.start_date !== undefined ? patch.start_date : existing?.start_date ?? null
  const nextTarget = patch.target_date !== undefined ? patch.target_date : existing?.target_date ?? null
  const clamps = planSubGoalDateClamps(id, nextStart, nextTarget, all)
  const { relationshipWeight, ...fields } = patch
  const link = await subgoalWeightChanges(id, relationshipWeight)
  await mutateMany([{ entity: 'goal', entityId: id, patch: fields }, ...clamps, ...link])
}

async function subgoalWeightChanges(id: string, edit: GoalInput['relationshipWeight'], now?: number): Promise<Change[]> {
  return edit ? [await goalLinkChange(edit.parentId, 'subgoal', id, edit.weight, now)] : []
}

export async function deleteGoal(id: string, now = Date.now()): Promise<void> {
  await mutateMany([{ entity: 'goal', entityId: id, patch: { deleted_at: now } }])
}

async function goalLinkChange(goalId: string, targetKind: 'task' | 'habit' | 'project' | 'label' | 'subgoal', targetId: string, weight = 1, now = Date.now()): Promise<Change> {
  const id = nameId('goal-link', `${goalId}:${targetKind}:${targetId}`)
  // A live link keeps when it was made: a new weight is no new evidence (a goal's trend reads it).
  const live = await db.goalLinks.get(id)
  const created = live && !live.deleted_at ? live.created_at : now
  return {
    entity: 'goal_link',
    entityId: id,
    patch: { goal_id: goalId, target_kind: targetKind, target_id: targetId, weight, created_at: created, deleted_at: null },
  }
}

export async function setGoalLink(goalId: string, targetKind: 'task' | 'habit' | 'project' | 'label' | 'subgoal', targetId: string, weight = 1, now = Date.now()): Promise<string> {
  const change = await goalLinkChange(goalId, targetKind, targetId, weight, now)
  await mutateMany([change])
  return change.entityId
}

export async function removeGoalLink(linkId: string, now = Date.now()): Promise<void> {
  await mutateMany([{ entity: 'goal_link', entityId: linkId, patch: { deleted_at: now } }])
}

/** Record a value from a goal's page: a reading of the goal's measure (measures D3), which keeps goal_id for older clients. */
export async function logGoalMetric(goalOrId: string | Pick<Goal, 'id' | 'metric_measure_id'>, date: string, value: number, note = '', now = Date.now()): Promise<string> {
  const id = uuid()
  // The stored goal, not the caller's copy: its measure may have just been made (measures D3).
  const goalId = typeof goalOrId === 'string' ? goalOrId : goalOrId.id
  const goal = (await db.goals.get(goalId)) ?? (typeof goalOrId === 'string' ? { id: goalId, metric_measure_id: null } : goalOrId)
  // A habit's number is worked out from the habit, an automatic measure is recorded by the server (measures D4, D5).
  if (isHabitNumber(goal.metric_measure_id)) throw new Error(t('This goal reads a habit; log the habit instead.'))
  if (statIdOf(goal.metric_measure_id)) throw new Error(t('This goal reads a stat.'))
  const measureId = goal.metric_measure_id || null
  if (measureId && (await db.measures.get(measureId))?.kind === 'automatic') throw new Error(t('OpenTodo records this measure itself.'))
  await mutateMany([{
    entity: 'goal_metric_entry',
    entityId: id,
    patch: { goal_id: goal.id, measure_id: measureId, date, value, note, created_at: now, deleted_at: null },
  }])
  return id
}

// Do not overwrite another device's changes to fields the user left alone.
export async function editGoalMetric(original: GoalMetricEntry, date: string, value: number, note: string): Promise<void> {
  if (original.measure_id && (await db.measures.get(original.measure_id))?.kind === 'automatic') throw new Error(t('OpenTodo records this measure itself.'))
  const patch: Record<string, unknown> = {}
  if (date !== original.date) patch.date = date
  if (value !== original.value) patch.value = value
  if (note !== original.note) patch.note = note
  if (Object.keys(patch).length) await mutate('goal_metric_entry', original.id, patch)
}

export function deleteGoalMetric(id: string): Promise<void> {
  return mutate('goal_metric_entry', id, { deleted_at: Date.now() })
}
