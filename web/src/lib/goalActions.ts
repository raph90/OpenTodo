// Goal write actions (OpenSpec change goals, design D1): every write goes
// through mutate or mutateMany (the op log), works offline, and clamps sub-goal dates in
// the same batch when a parent's dates narrow.
import { db } from './db'
import { byGoalLinkId, goalRelationships } from './goalRelationships'
import { t } from './i18n'
import { nameId, uuid } from './ids'
import { isHabitNumber, statIdOf } from './measures'
import { mutate, mutateMany, type Change } from './ops'
import { planMove, planStep, type Placement, type PositionChange } from './ordering'
import type { Goal, GoalLink, GoalMetricEntry } from './types'

export type ParentEdit =
  | { action: 'add'; parentId: string; weight: number; contributes: boolean }
  | { action: 'edit'; parentId: string; legacy: boolean; weight?: number; contributes?: boolean }
  | { action: 'remove'; parentId: string }

export interface GoalInput {
  title: string
  start_date: string | null
  target_date: string | null
  parent_id?: string | null
  counts_towards_parent?: boolean
  success_percent?: number | null
  parentEdits?: ParentEdit[]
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
export function planSubGoalDateClamps(parentId: string, startDate: string | null, targetDate: string | null, goals: readonly Goal[], links: readonly GoalLink[] = []): Change[] {
  const changes: Change[] = []
  const { edges } = goalRelationships(goals, links)
  const shared = new Set(edges.filter((e) => !e.legacy).map((e) => e.childId))
  const legacy = new Set(edges.filter((e) => e.legacy && e.parentId === parentId).map((e) => e.childId))
  for (const child of goals) {
    if (!legacy.has(child.id) || shared.has(child.id)) continue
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
  const parents = input.parentEdits?.length
    ? parentChanges(id, input.parentEdits, await db.goals.toArray(), [], now)
    : []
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
  }, ...parents])
  return id
}

export async function updateGoal(id: string, patch: Partial<GoalInput> & { done_at?: number }, now = Date.now()): Promise<void> {
  const { parentEdits, ...fields } = patch
  const changes: Change[] = Object.keys(fields).length ? [{ entity: 'goal', entityId: id, patch: fields }] : []
  if (parentEdits?.length || fields.parent_id || fields.start_date || fields.target_date) {
    const [all, links] = await Promise.all([db.goals.toArray(), db.goalLinks.toArray()])
    const existing = all.find((g) => g.id === id && !g.deleted_at)
    if (!existing) throw new Error(t('Goal not found'))
    if (fields.parent_id && goalRelationships(all, links).wouldCycle(fields.parent_id, id)) throw new Error(t('Goals cannot form a loop.'))
    if (parentEdits?.length) changes.push(...parentChanges(id, parentEdits, all, links, now))
    if ((fields.start_date && fields.start_date > (existing.start_date ?? '')) ||
        (fields.target_date && (!existing.target_date || fields.target_date < existing.target_date))) {
      const next = { ...existing, ...fields }
      changes.push(...planSubGoalDateClamps(id, next.start_date, next.target_date, all, links))
    }
  }
  if (changes.length) await mutateMany(changes)
}

function parentChanges(childId: string, edits: ParentEdit[], goals: Goal[], links: GoalLink[], now: number): Change[] {
  const relationships = goalRelationships(goals, links)
  const child = goals.find((g) => g.id === childId)
  const changes: Change[] = []
  for (const edit of edits) {
    const { parentId } = edit
    const pair = links.filter((l) => !l.deleted_at && l.goal_id === parentId && l.target_id === childId).sort(byGoalLinkId)
    const memberships = pair.filter((l) => l.target_kind === 'goal')
    const legacy = child?.parent_id === parentId
    if (edit.action === 'remove') {
      if (legacy) changes.push({ entity: 'goal', entityId: childId, patch: { parent_id: null, counts_towards_parent: false } })
      for (const link of memberships) changes.push({ entity: 'goal_link', entityId: link.id, patch: { deleted_at: now } })
      continue
    }
    const { weight, contributes } = edit
    if (weight !== undefined && (!Number.isSafeInteger(weight) || weight < 1)) throw new Error(t('Weight must be a positive integer.'))
    if (edit.action === 'add') {
      if (!goals.some((g) => g.id === parentId && !g.deleted_at)) throw new Error(t('Goal not found'))
      if (relationships.wouldCycle(parentId, childId)) throw new Error(t('Goals cannot form a loop.'))
    }
    // A legacy weight belongs to the displayed pair even if sync moved the child.
    if (edit.action === 'edit' ? edit.legacy : legacy) {
      if (legacy && contributes !== undefined) changes.push({ entity: 'goal', entityId: childId, patch: { counts_towards_parent: contributes } })
      if (weight !== undefined) {
        const old = pair.findLast((l) => l.target_kind === 'subgoal')
        changes.push(old ? { entity: 'goal_link', entityId: old.id, patch: { weight } } : newLink(parentId, 'subgoal', childId, weight, now))
      }
    } else if (memberships.length) {
      const patch = { ...(weight !== undefined && { weight }), ...(contributes !== undefined && { contributes }) }
      changes.push({ entity: 'goal_link', entityId: memberships[0].id, patch })
    } else if (edit.action === 'add') {
      const link = newLink(parentId, 'goal', childId, edit.weight, now)
      link.patch.contributes = contributes
      changes.push(link)
    }
  }
  return changes
}

export async function deleteGoal(id: string, now = Date.now()): Promise<void> {
  await mutateMany([{ entity: 'goal', entityId: id, patch: { deleted_at: now } }])
}

type LinkKind = 'task' | 'habit' | 'project' | 'label' | 'subgoal' | 'goal'

function newLink(goalId: string, targetKind: LinkKind, targetId: string, weight: number, now: number): Change {
  const id = nameId('goal-link', `${goalId}:${targetKind}:${targetId}`)
  return {
    entity: 'goal_link',
    entityId: id,
    patch: { goal_id: goalId, target_kind: targetKind, target_id: targetId, weight, created_at: now, deleted_at: null },
  }
}

export async function setGoalLink(goalId: string, targetKind: LinkKind, targetId: string, weight = 1, now = Date.now()): Promise<string> {
  if (targetKind === 'goal') {
    await updateGoal(targetId, { parentEdits: [{ action: 'add', parentId: goalId, weight, contributes: true }] }, now)
    const kind = (await db.goals.get(targetId))?.parent_id === goalId ? 'subgoal' : 'goal'
    return nameId('goal-link', `${goalId}:${kind}:${targetId}`)
  }
  const change = newLink(goalId, targetKind, targetId, weight, now)
  const live = await db.goalLinks.get(change.entityId)
  if (live && !live.deleted_at) change.patch = { weight }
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

async function writeGoalPositions(plan: PositionChange[] | null): Promise<boolean> {
  if (!plan?.length) return false
  await mutateMany(plan.map((c) => ({ entity: 'goal' as const, entityId: c.id, patch: { position: c.position } })))
  return true
}

const siblingGoals = async (ids: readonly string[]) => {
  const keep = new Set(ids)
  return (await db.goals.toArray()).filter((g) => keep.has(g.id) && !g.deleted_at)
}

/** Put a goal at a place among its siblings as a list shows them (goal-manual-order): drag and drop. */
export async function moveGoalTo(id: string, siblingIds: readonly string[], at: Placement): Promise<boolean> {
  return writeGoalPositions(planMove(await siblingGoals(siblingIds), id, at))
}

/** Move a goal one place up or down among its siblings (goal-manual-order): Alt+Up and Alt+Down. */
export async function stepGoal(id: string, siblingIds: readonly string[], step: -1 | 1): Promise<boolean> {
  return writeGoalPositions(planStep(await siblingGoals(siblingIds), id, step))
}
