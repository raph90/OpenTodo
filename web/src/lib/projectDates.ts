// A project's start date and deadline (OpenSpec change project-dates): the start
// is on or before the deadline, and a sub-project's dates sit inside its
// parent's. An undated parent, or an unset side of it, sets no bound. The app
// refuses an edit that breaks the rule; sync keeps what arrives. Twin of
// internal/projectdates.
import { db } from './db'
import { t } from './i18n'
import { request } from './api'
import { membershipMap } from './sharing'
import { withProjectDatesLock } from './projectDatesLock'
import { apply, type UndoableResult } from './undoActions'
import type { Project, Task } from './types'

export { datesClash, datesOf, datesProblem, datesText, inside, storedProblem, type ProjectDates } from './projectDatesRule'
import { datesOf, storedProblem, type ProjectDates } from './projectDatesRule'

/**
 * The server's check against the relatives this device does not hold (a private sub-project of a
 * shared parent, a parent the person cannot open: PR #162 review): the rule's message, or null when
 * the dates fit, the device is offline or the server cannot say (sync then keeps and flags a clash).
 */
async function serverProblem(id: string, dates: ProjectDates): Promise<string | null> {
  try {
    const r = await request<{ problem: string | null }>('POST', `/api/v1/projects/${encodeURIComponent(id)}/dates-check`,
      { start_date: dates.start || null, deadline: dates.deadline || null })
    return r.problem ?? null
  } catch {
    return null
  }
}

/** Whether the project or one of its ancestors is shared: only then can a relative be hidden from this device. */
async function sharedAround(id: string): Promise<boolean> {
  const members = await membershipMap()
  const seen = new Set<string>()
  for (let at: string | null | undefined = id; at && !seen.has(at); at = (await db.projects.get(at))?.parent_id) {
    if (members.has(at)) return true
    seen.add(at)
  }
  return false
}

/**
 * Sets the dates a person edited (`edit`: only those fields) as one step of undo history, or throws
 * with the reason when the rule refuses them. The edit is merged onto the stored row under the
 * project-dates lock, so a date another device changed while a dialog stood open is kept, not
 * written back from what the dialog first read (PR 159 review); only a date that changes is written.
 */
export async function setProjectDates(id: string, edit: Partial<ProjectDates>): Promise<UndoableResult> {
  const merged = async () => {
    const p = await db.projects.get(id)
    return p && !p.deleted_at ? { p, dates: { ...datesOf(p), ...edit } } : null
  }
  const first = await merged()
  if (!first) return { entry: null, label: '' }
  const remote = (await sharedAround(id)) ? await serverProblem(id, first.dates) : null
  if (remote) throw new Error(remote)
  return withProjectDatesLock(async () => {
    const now = await merged()
    if (!now) return { entry: null, label: '' }
    const problem = await storedProblem(id, now.dates)
    if (problem) throw new Error(problem)
    const before = datesOf(now.p)
    const patch: Record<string, string | null> = {}
    if (now.dates.start !== before.start) patch.start_date = now.dates.start || null
    if (now.dates.deadline !== before.deadline) patch.deadline = now.dates.deadline || null
    if (!Object.keys(patch).length) return { entry: null, label: '' }
    return apply([{ entity: 'project', entityId: id, patch }], t('Dates of {name}', { name: now.p.name }))
  })
}

/**
 * A project's live, unarchived sub-projects as timeline rows (project-dates, the roadmap): a task's
 * shape with the project's start and deadline, so the task timeline draws, drags and steps them.
 */
export function roadmapRows(parentId: string, projects: readonly Project[]): Task[] {
  return projects.filter((p) => p.parent_id === parentId && !p.deleted_at && !p.archived)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((p) => roadmapRow(p))
}

function roadmapRow(p: Project): Task {
  return { id: p.id, title: p.name, start: p.start_date ?? null, deadline: p.deadline ?? null, due: null, blocked_by: [] } as unknown as Task
}

/** The roadmap's editor: a sub-project's rows read from the store, and a move or resize written through the dates rule. */
export const roadmapEditor = (ids: ReadonlySet<string>, canEdit: (id: string) => boolean) => ({
  owns: (id: string) => ids.has(id),
  canEdit,
  read: async (id: string) => {
    const p = await db.projects.get(id)
    return p && !p.deleted_at ? roadmapRow(p) : undefined
  },
  write: async (id: string, patch: Partial<Pick<Task, 'due' | 'start' | 'deadline'>>): Promise<UndoableResult> => {
    // Only the dates the edit moves, merged onto the stored ones under the lock.
    const edit: Partial<ProjectDates> = {}
    if (patch.start !== undefined) edit.start = patch.start ?? ''
    if (patch.deadline !== undefined) edit.deadline = patch.deadline ?? ''
    // An undated sub-project dropped on a day takes it as its deadline.
    if (patch.due?.date) edit.deadline = patch.due.date
    return setProjectDates(id, edit)
  },
})
