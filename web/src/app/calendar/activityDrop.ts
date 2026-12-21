// An activity dropped from the planning list (fork: plan-activities): a new task named as the
// activity, due at the time or on the day it landed on (in a slot: the slot's day, then into the
// slot), that logs the activity when completed. Undo takes the task back.
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { activityOfDrag, scheduleActivity } from '../../lib/scheduleActivity'
import type { Due } from '../../lib/types'
import type { DropTarget } from '../calendarDrag'

/** Schedules the activity a drag id names; false for a task's drag id, which the view handles. */
export function commitActivityDrop(dragId: string, target: DropTarget, hhmm: (minutes: number) => string, opts: { slotDate?: (slotId: string) => string | undefined; onDone?: (taskId: string) => void } = {}): boolean {
  const activityId = activityOfDrag(dragId)
  if (!activityId) return false
  const slotDate = target.type === 'into-slot' ? opts.slotDate?.(target.slotId) : undefined
  const due: Due | null = target.type === 'slot' ? { date: target.date, time: hhmm(target.start) }
    : target.type === 'lane' ? { date: target.date }
      : slotDate ? { date: slotDate } : null
  if (!due) return true
  act((async () => {
    const r = await scheduleActivity(activityId, due)
    if (!r) return
    if (r.entry) showUndoToast(r.label, r.entry.id)
    if (target.type === 'into-slot') {
      const { addTaskToSlot } = await import('../../lib/slots')
      const { runSlot } = await import('./slotActions')
      await runSlot(addTaskToSlot(target.slotId, r.id))
    }
    opts.onDone?.(r.id)
  })())
  return true
}
