// A project's start date and deadline (OpenSpec change project-dates): the start
// is on or before the deadline, and a sub-project's dates sit inside its
// parent's. An undated parent, or an unset side of it, sets no bound. The app
// refuses an edit that breaks the rule; sync keeps what arrives. Twin of
// internal/projectdates.
import { db } from './db'
import { formatDateRange, formatShort } from './dates'
import { t } from './i18n'
import { request } from './api'
import { membershipMap } from './sharing'
import { withProjectDatesLock } from './projectDatesLock'
import { apply, type UndoableResult } from './undoActions'
import type { GoalLink, Project, Task } from './types'

export interface ProjectDates { start: string; deadline: string }

export const datesOf = (p: Pick<Project, 'start_date' | 'deadline'>): ProjectDates => ({ start: p.start_date ?? '', deadline: p.deadline ?? '' })

/** Whether `d` sits within `parent`: an undated project always fits, an unset side of the parent sets no bound. */
export function inside(d: ProjectDates, parent: ProjectDates): boolean {
  const from = d.start || d.deadline, to = d.deadline || d.start
  if (!from) return true
  return (!parent.start || from >= parent.start) && (!parent.deadline || to <= parent.deadline)
}

/** The dates as words: "1 Jan – 31 Mar", "From 1 Jan", "Due 31 Mar", or '' when undated. */
export function datesText(d: ProjectDates): string {
  if (d.start && d.deadline) return formatDateRange(d.start, d.deadline, { day: 'numeric', month: 'short' })
  if (d.start) return t('From {date}', { date: formatShort(d.start) })
  if (d.deadline) return t('Due {date}', { date: formatShort(d.deadline) })
  return ''
}

/** Why `own` cannot be written, or null: start after deadline, outside the parent's dates, or leaving out a sub-project. */
export function datesProblem(own: ProjectDates, parent: ProjectDates | null, children: readonly { name: string; dates: ProjectDates }[]): string | null {
  if (own.start && own.deadline && own.start > own.deadline) return t('The start must be on or before the deadline.')
  if (parent && !inside(own, parent)) return t('The dates must sit inside the parent project’s: {range}.', { range: datesText(parent) })
  const out = children.find((c) => !inside(c.dates, own))
  if (out) return t('The dates must hold the sub-project {name}: {range}.', { name: out.name, range: datesText(out.dates) })
  return null
}

/** Whether a stored project breaks the rule (a violation that arrived by sync): flagged, never changed. */
export function datesClash(p: Project, all: readonly Project[]): boolean {
  const parent = p.parent_id ? all.find((x) => x.id === p.parent_id && !x.deleted_at) : undefined
  return !!parent && !inside(datesOf(p), datesOf(parent))
}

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
 * Sets a project's dates as one step of undo history, or throws with the reason when the rule
 * refuses them. Only a date that changes is written, so a deadline edit never restamps the start
 * another device may have changed (PR #162 review). The read, the check and the write hold the
 * project-dates lock, so two saves at once cannot each pass against the other's old dates.
 */
export async function setProjectDates(id: string, dates: ProjectDates): Promise<UndoableResult> {
  const remote = (await sharedAround(id)) ? await serverProblem(id, dates) : null
  if (remote) throw new Error(remote)
  return withProjectDatesLock(async () => {
    const all = (await db.projects.toArray()).filter((p) => !p.deleted_at)
    const p = all.find((x) => x.id === id)
    if (!p) return { entry: null, label: '' }
    const parent = p.parent_id ? all.find((x) => x.id === p.parent_id) : undefined
    const children = all.filter((c) => c.parent_id === id).map((c) => ({ name: c.name, dates: datesOf(c) }))
    const problem = datesProblem(dates, parent ? datesOf(parent) : null, children)
    if (problem) throw new Error(problem)
    const before = datesOf(p)
    const patch: Record<string, string | null> = {}
    if (dates.start !== before.start) patch.start_date = dates.start || null
    if (dates.deadline !== before.deadline) patch.deadline = dates.deadline || null
    if (!Object.keys(patch).length) return { entry: null, label: '' }
    return apply([{ entity: 'project', entityId: id, patch }], t('Dates of {name}', { name: p.name }))
  })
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

/** A project as a timeline row: a task's shape with its start and deadline. */
export function projectRow(p: Project): Task {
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
    const p = await db.projects.get(id)
    if (!p) return { entry: null, label: '' }
    const dates = datesOf(p)
    if (patch.start !== undefined) dates.start = patch.start ?? ''
    if (patch.deadline !== undefined) dates.deadline = patch.deadline ?? ''
    // An undated sub-project dropped on a day takes it as its deadline.
    if (patch.due?.date) dates.deadline = patch.due.date
    return setProjectDates(id, dates)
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
