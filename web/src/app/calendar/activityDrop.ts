// An activity dropped from the planning list (fork: plan-activities): a new task named as the
// activity, due at the time or on the day it landed on (in a slot: the slot's day, listed in it),
// that logs the activity when completed. Undo takes the task back.
import { act } from '../actionError'
import { showBulkToast, showUndoToast } from '../bulk/toastStore'
import { activityOfDrag, scheduleActivity } from '../../lib/scheduleActivity'
import type { Due, Task } from '../../lib/types'
import type { DropTarget } from '../calendarDrag'

/** Schedules the activity a drag id names; false for a task's drag id, which the view handles. */
export function commitActivityDrop(dragId: string, target: DropTarget, hhmm: (minutes: number) => string, opts: { onDone?: (taskId: string) => void } = {}): boolean {
  const activityId = activityOfDrag(dragId)
  if (!activityId) return false
  const due: Due | null = target.type === 'slot' ? { date: target.date, time: hhmm(target.start) } : target.type === 'lane' ? { date: target.date } : null
  // Into a slot: the task, its link and its place in the slot are one step with Undo, refused while the slot is full.
  const slotId = target.type === 'into-slot' ? target.slotId : undefined
  if (!due && !slotId) return true
  act((async () => {
    const r = await scheduleActivity(activityId, due, slotId ? { slotId } : {})
    if (!r) return
    if ('error' in r) return showBulkToast(r.error, null)
    if (r.entry) showUndoToast(r.label, r.entry.id)
    opts.onDone?.(r.id)
  })())
  return true
}

/**
 * The task a drag or a placement shows for `id`: the task itself, or for an activity from the list
 * the activity as an undated task under its drag id, so the ghost, the label and the tap bar name it.
 */
export function viewTaskOf(id: string, tasks: ReadonlyMap<string, Task>, activities: ReadonlyMap<string, Task>): Task | undefined {
  const own = tasks.get(id)
  if (own) return own
  const activity = activities.get(activityOfDrag(id) ?? '')
  return activity && { ...activity, id, due: null }
}
