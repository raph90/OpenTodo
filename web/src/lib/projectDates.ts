// A project's start date and deadline (OpenSpec change project-dates): the start
// is on or before the deadline, and a sub-project's dates sit inside its
// parent's. An undated parent, or an unset side of it, sets no bound. The app
// refuses an edit that breaks the rule; sync keeps what arrives. Twin of
// internal/projectdates.
import { db } from './db'
import { t } from './i18n'
import { toProposed } from './bulk'
import { getDeviceId } from './ops'
import { withProjectDatesLock } from './projectDatesLock'
import { hiddenProblem } from './projectDatesRemote'
import { applyBatch } from './undo'
import type { UndoableResult } from './undoActions'
import type { GoalLink, Project, Task } from './types'

export { datesClash, datesOf, datesText, type ProjectDates } from './projectDatesRule'
import { datesOf, spanOf, storedProblem, type ProjectDates } from './projectDatesRule'

/**
 * Sets the dates a person edited (`edit`: only those fields) as one step of undo history, or throws
 * with the reason when the rule refuses them. The edit is merged onto the stored row under the
 * project-dates lock, so a date another device changed while a dialog stood open is kept, not
 * written back from what the dialog first read (PR 159 review); only a date that changes is written.
 * The server's check runs first (a network call cannot sit inside a transaction); the merge, the
 * local check and the write then share one read-write transaction, so a sync cannot change a
 * relative or the unchanged date between them (PR 166 review).
 */
export async function setProjectDates(id: string, edit: Partial<ProjectDates>): Promise<UndoableResult> {
  const merged = async () => {
    const p = await db.projects.get(id)
    return p && !p.deleted_at ? { p, dates: { ...datesOf(p), ...edit } } : null
  }
  const first = await merged()
  if (!first) return { entry: null, label: '' }
  const remote = await hiddenProblem(id, first.dates)
  if (remote) throw new Error(remote)
  await getDeviceId()
  return withProjectDatesLock(() => db.transaction('rw', db.tables, async () => {
    const now = await merged()
    if (!now) return { entry: null, label: '' }
    const problem = await storedProblem(id, now.dates)
    if (problem) throw new Error(problem)
    const before = datesOf(now.p)
    const patch: Record<string, string | null> = {}
    if (now.dates.start !== before.start) patch.start_date = now.dates.start || null
    if (now.dates.deadline !== before.deadline) patch.deadline = now.dates.deadline || null
    if ((now.dates.sector ?? '') !== (before.sector ?? '')) patch.sector = now.dates.sector ?? ''
    if (!Object.keys(patch).length) return { entry: null, label: '' }
    const label = t('Dates of {name}', { name: now.p.name })
    // No links or check-ins follow a project's dates; no native call inside the transaction.
    const entry = await applyBatch(await toProposed([{ entity: 'project', entityId: id, patch }]), { source: 'action', label, linksPlanned: true, publishLater: true })
    return { entry, label }
  }))
}

/**
 * A project's live, unarchived sub-projects as timeline rows (project-dates, the roadmap): a task's
 * shape with the project's start and deadline, so the task timeline draws, drags and steps them.
 */
export function roadmapRows(parentId: string, projects: readonly Project[]): Task[] {
  return projects.filter((p) => p.parent_id === parentId && !p.deleted_at && !p.archived)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((p) => projectRow(p))
}

/** A project as a timeline row: a task's shape with its start and deadline, or with no dates its sector's first and last day (project-sectors D5). */
export function projectRow(p: Project): Task {
  const own = datesOf(p)
  const span = !own.start && !own.deadline ? spanOf(own) : null
  // A planned period ends the bar as a due day, not a deadline: the roadmap marks no deadline it does not have.
  if (span) return { id: p.id, title: p.name, start: span.from, deadline: null, due: { date: span.to }, blocked_by: [] } as unknown as Task
  return { id: p.id, title: p.name, start: p.start_date ?? null, deadline: p.deadline ?? null, due: null, blocked_by: [] } as unknown as Task
}

/** The roadmap's editor: a sub-project's rows read from the store, and a move or resize written through the dates rule. */
export const roadmapEditor = (ids: ReadonlySet<string>, canEdit: (id: string) => boolean) => ({
  owns: (id: string) => ids.has(id),
  canEdit,
  read: async (id: string) => {
    const p = await db.projects.get(id)
    return p && !p.deleted_at ? projectRow(p) : undefined
  },
  write: async (id: string, patch: Partial<Pick<Task, 'due' | 'start' | 'deadline'>>): Promise<UndoableResult> => {
    // Only the dates the edit moves, merged onto the stored ones under the lock.
    const edit: Partial<ProjectDates> = {}
    // A bar drawn from the sector (no dates yet): a move or resize fixes both of its ends (project-sectors D5).
    const stored = await db.projects.get(id)
    const span = stored && !stored.start_date && !stored.deadline ? spanOf(datesOf(stored)) : null
    if (span) { edit.start = span.from; edit.deadline = span.to }
    if (patch.start !== undefined) edit.start = patch.start ?? ''
    if (patch.deadline !== undefined) edit.deadline = patch.deadline ?? ''
    // An undated sub-project dropped on a day takes it as its deadline.
    if (patch.due?.date) edit.deadline = patch.due.date
    return setProjectDates(id, edit)
  },
})

/** A project deadline on a goal's plan (projects-timeline): the project, its name, its day. */
export interface PlanDeadline { id: string; name: string; date: string }

/**
 * The deadlines of the projects a goal is linked to, and of their sub-projects, by day: shown on the
 * goal's plan in the week they fall, so the plan is drawn against them.
 */
export function goalDeadlines(goalId: string, links: readonly Pick<GoalLink, 'goal_id' | 'target_kind' | 'target_id' | 'deleted_at'>[], projects: readonly Project[]): Map<string, PlanDeadline[]> {
  const live = projects.filter((p) => !p.deleted_at && !p.archived)
  const kids = new Map<string, Project[]>()
  for (const p of live) if (p.parent_id) kids.set(p.parent_id, [...(kids.get(p.parent_id) ?? []), p])
  const seen = new Set<string>()
  const out = new Map<string, PlanDeadline[]>()
  const visit = (p: Project) => {
    if (seen.has(p.id)) return
    seen.add(p.id)
    if (p.deadline) out.set(p.deadline, [...(out.get(p.deadline) ?? []), { id: p.id, name: p.name, date: p.deadline }])
    for (const c of kids.get(p.id) ?? []) visit(c)
  }
  const byId = new Map(live.map((p) => [p.id, p]))
  for (const l of links) {
    if (l.goal_id !== goalId || l.deleted_at || l.target_kind !== 'project' || !l.target_id) continue
    const p = byId.get(l.target_id)
    if (p) visit(p)
  }
  return out
}
