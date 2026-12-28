// The server's half of the project-dates rule (OpenSpec change project-dates): the relatives this
// device does not hold, a private sub-project of a shared parent or a parent the person cannot open.
import { request } from './api'
import { db } from './db'
import type { ProjectDates } from './projectDatesRule'
import { membershipMap } from './sharing'

/**
 * The server's check (PR #162 review): the rule's message, or null when the dates fit, the device is
 * offline or the server cannot say (sync then keeps and flags a clash).
 */
export async function serverProblem(id: string, dates: ProjectDates): Promise<string | null> {
  try {
    const r = await request<{ problem: string | null }>('POST', `/api/v1/projects/${encodeURIComponent(id)}/dates-check`,
      { start_date: dates.start || null, deadline: dates.deadline || null, sector: dates.sector || null })
    return r.problem ?? null
  } catch {
    return null
  }
}

/** Whether the project or one of its ancestors is shared: only then can a relative be hidden from this device. */
export async function sharedAround(id: string): Promise<boolean> {
  const members = await membershipMap()
  const seen = new Set<string>()
  for (let at: string | null | undefined = id; at && !seen.has(at); at = (await db.projects.get(at))?.parent_id) {
    if (members.has(at)) return true
    seen.add(at)
  }
  return false
}

/** The server's problem with these dates when a relative may be hidden from this device, else null. */
export async function hiddenProblem(id: string, dates: ProjectDates): Promise<string | null> {
  return (await sharedAround(id)) ? serverProblem(id, dates) : null
}
