// A project's start date and deadline (OpenSpec change project-dates): the start
// is on or before the deadline, and a sub-project's dates sit inside its
// parent's. An undated parent, or an unset side of it, sets no bound. The app
// refuses an edit that breaks the rule; sync keeps what arrives. Twin of
// internal/projectdates.
import { db } from './db'
import { formatDateRange, formatShort } from './dates'
import { t } from './i18n'
import { getDeviceId, mutate, mutationTables } from './ops'
import type { Project, Task } from './types'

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

/** Sets a project's dates, or throws with the reason when the rule refuses them. */
export async function setProjectDates(id: string, dates: ProjectDates): Promise<void> {
  // The read, the check and the write are one transaction, so two tabs saving a parent and its
  // sub-project at once cannot each pass against the other's old dates (PR #159 review).
  await getDeviceId()
  await db.transaction('rw', mutationTables(), async () => {
    const all = (await db.projects.toArray()).filter((p) => !p.deleted_at)
    const p = all.find((x) => x.id === id)
    if (!p) return
    const parent = p.parent_id ? all.find((x) => x.id === p.parent_id) : undefined
    const children = all.filter((c) => c.parent_id === id).map((c) => ({ name: c.name, dates: datesOf(c) }))
    const problem = datesProblem(dates, parent ? datesOf(parent) : null, children)
    if (problem) throw new Error(problem)
    await mutate('project', id, { start_date: dates.start || null, deadline: dates.deadline || null })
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
  write: async (id: string, patch: Partial<Pick<Task, 'due' | 'start' | 'deadline'>>) => {
    const p = await db.projects.get(id)
    if (!p) return
    const dates = datesOf(p)
    if (patch.start !== undefined) dates.start = patch.start ?? ''
    if (patch.deadline !== undefined) dates.deadline = patch.deadline ?? ''
    // An undated sub-project dropped on a day takes it as its deadline.
    if (patch.due?.date) dates.deadline = patch.due.date
    await setProjectDates(id, dates)
  },
})
