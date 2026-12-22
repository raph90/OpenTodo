// Whether the planning list was left open (GitHub issue 384, plan-list-remembered): a light
// module, so a page can ask before it loads the list itself (fork: today-plan-list).
import { readString, writeString } from '../../lib/deviceStorage'

export const PLAN_OPEN_KEY = 'opentodo.calendarPlan.open'
export function readPlanOpen(): boolean {
  return readString(PLAN_OPEN_KEY) === '1'
}
export function savePlanOpen(open: boolean): void {
  writeString(PLAN_OPEN_KEY, open ? '1' : null) // storage unavailable: the list just is not remembered
}
