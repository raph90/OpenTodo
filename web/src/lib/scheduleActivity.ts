// Scheduling an activity (fork change plan-activities): an activity dragged from the planning
// list onto the calendar or Today becomes a task named as the activity, due then, that logs the
// activity when completed (the link a task's Activity picker makes). One batch with Undo.
import { taskActivityEdit } from './activityLinks'
import { toProposed } from './bulk'
import { db } from './db'
import { t } from './i18n'
import { getDeviceId, planTask, type Change } from './ops'
import { applyBatch } from './undo'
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

/** A task for `activityId` due `due` (the activity's estimate, if any), linked to log it when done. Null when the activity is gone. */
export async function scheduleActivity(activityId: string, due: Due, extra: { day_part?: 'morning' | 'afternoon' | null; evening?: boolean } = {}): Promise<Scheduled | null> {
  const activity = await db.tasks.get(activityId)
  if (!activity || activity.deleted_at || !activity.habit_activity) return null
  const userId = ((await db.meta.get('userId'))?.value as string | undefined) ?? ''
  const planned = await planTask({ title: activity.title, project_id: null, due, estimate_minutes: activity.estimate_minutes ?? undefined })
  const changes: Change[] = [
    { entity: 'task', entityId: planned.id, patch: { ...planned.change.patch, ...extra } },
    taskActivityEdit(planned.id, activityId, userId),
  ]
  const label = t('Scheduled {title}', { title: activity.title || t('Untitled') })
  await getDeviceId()
  const entry = await applyBatch(await toProposed(changes), { source: 'action', label })
  return { id: planned.id, entry, label }
}
