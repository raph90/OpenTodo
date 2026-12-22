// A project's start date and deadline (OpenSpec change project-dates): the start
// is on or before the deadline, and a sub-project's dates sit inside its
// parent's. An undated parent, or an unset side of it, sets no bound. The app
// refuses an edit that breaks the rule; sync keeps what arrives. Twin of
// internal/projectdates.
import { db } from './db'
import { formatDateRange, formatShort } from './dates'
import { t } from './i18n'
import { getDeviceId, mutate, mutationTables } from './ops'
import type { Project } from './types'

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
