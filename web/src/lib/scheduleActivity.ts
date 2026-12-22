// Scheduling an activity (fork change plan-activities): an activity dragged from the planning
// list onto the calendar or Today becomes a task named as the activity, due then, that logs the
// activity when completed (the link a task's Activity picker makes). One batch with Undo.
import { taskActivityEdit } from './activityLinks'
import { toProposed } from './bulk'
import { db } from './db'
import { t } from './i18n'
import { getDeviceId, planTask, type Change } from './ops'
import { applyBatch } from './undo'
import { MAX_SLOT_TASKS } from './slots'
import { withSlotLock } from './slotLock'
import type { Due } from './types'

/** A planning-list row's drag id for an activity: kept apart from a task's, so a drop never moves the activity itself. */
const PREFIX = 'activity:'
export const activityDragId = (id: string): string => `${PREFIX}${id}`
/** The activity a drag id names, or null for a task's. */
export const activityOfDrag = (dragId: string): string | null => (dragId.startsWith(PREFIX) ? dragId.slice(PREFIX.length) : null)

export interface Scheduled {
  /** The new task's id. */
  id: string
  entry: { id: string } | null
  label: string
}

/**
 * A task for `activityId` due `due` (the activity's estimate, if any), linked to log it when done;
 * with `slotId`, due on the slot's day and listed in it, in the same step. Null when the activity
 * or the slot is gone; the slot's reason when it is full.
 */
export function scheduleActivity(activityId: string, due: Due | null, extra: { day_part?: 'morning' | 'afternoon' | null; evening?: boolean; slotId?: string } = {}): Promise<Scheduled | { error: string } | null> {
  // Into a slot, the read, the capacity check and the write run one at a time.
  return extra.slotId ? withSlotLock(() => scheduleNow(activityId, due, extra)) : scheduleNow(activityId, due, extra)
}

async function scheduleNow(activityId: string, due: Due | null, extra: { day_part?: 'morning' | 'afternoon' | null; evening?: boolean; slotId?: string }): Promise<Scheduled | { error: string } | null> {
  const { slotId, ...fields } = extra
  const [activity, slot] = await Promise.all([db.tasks.get(activityId), slotId ? db.slots.get(slotId) : undefined])
  if (!activity || activity.deleted_at || !activity.habit_activity) return null
  if (slotId && (!slot || slot.deleted_at || !slot.date)) return null
  if (slot && (slot.task_ids ?? []).length >= MAX_SLOT_TASKS) return { error: t('A slot holds up to {n} tasks.', { n: MAX_SLOT_TASKS }) }
  if (slot) due = { date: slot.date! }
  if (!due) return null
  const userId = ((await db.meta.get('userId'))?.value as string | undefined) ?? ''
  const planned = await planTask({ title: activity.title, project_id: null, due, estimate_minutes: activity.estimate_minutes ?? undefined })
  const changes: Change[] = [
    { entity: 'task', entityId: planned.id, patch: { ...planned.change.patch, ...fields } },
    taskActivityEdit(planned.id, activityId, userId),
  ]
  const proposed = await toProposed(changes)
  if (slot) proposed.push({ entity: 'slot', entityId: slot.id, patch: { task_ids: [...(slot.task_ids ?? []), planned.id] } })
  const label = t('Scheduled {title}', { title: activity.title || t('Untitled') })
  await getDeviceId()
  const entry = await applyBatch(proposed, { source: 'action', label })
  return { id: planned.id, entry, label }
}
