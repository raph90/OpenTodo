// The calendar view on screen and what dragging a task onto it does: read by the planning
// list and by the subtasks of a task panel open beside the calendar.
import { useEffect, type PointerEvent, type RefObject } from 'react'
import { resettable } from '../../lib/moduleState'

export interface PlanActions {
  /** `from` 'panel': a subtask dragged from the task panel; the drop leaves the panel on its parent. */
  onPointerDown: (e: PointerEvent, id: string, from?: 'panel') => void
  onPlace: (id: string) => void
  onOpen: (id: string) => void
  /** A tap on a list task where the list covers the calendar (plan-list-tap-to-place D1); absent elsewhere. */
  onTap?: (id: string) => void
  /** Escape while a task from the list is being placed: cancel the placement, not the list (GitHub issue 352). */
  onEscape?: () => boolean
}

/**
 * The calendar view on screen registers its actions while mounted, so the open list
 * keeps working when the user switches Day, Week, Month or Plan (GitHub issue 350): the
 * panel outlives the view that opened it.
 */
let mounted: RefObject<PlanActions> | null = null
resettable('calendar.planActions', () => { mounted = null })
export function usePlanActions(actions: RefObject<PlanActions>): void {
  useEffect(() => {
    mounted = actions
    return () => { if (mounted === actions) mounted = null }
  }, [actions])
}
/** The actions of the calendar view on screen, or null when none is: the planning list's rows and a task panel's subtasks drag with them. */
export function calendarPlanActions(): PlanActions | null {
  return mounted?.current ?? null
}
