// The project-dates rule (OpenSpec change project-dates), pure but for reading the stored
// relatives: the start is on or before the deadline, a sub-project's dates sit inside its
// parent's, and an undated parent, or an unset side of it, sets no bound. With no dates a
// project's time sector (project-sectors) is its span: its period's first and last day.
// Twin of internal/projectdates. Its own module so
// undo can check a reversal against it (PR 159 review) without importing the actions.
import { db } from './db'
import { formatDateRange, formatShort } from './dates'
import { t } from './i18n'
import { periodName, periodDates } from './sectorNames'
import { parseSector, periodRange } from './sectors'
import type { Project } from './types'

export interface ProjectDates { start: string; deadline: string; sector?: string }

export const datesOf = (p: Pick<Project, 'start_date' | 'deadline' | 'sector'>): ProjectDates => ({ start: p.start_date ?? '', deadline: p.deadline ?? '', sector: p.sector ?? '' })

/** A sector's first and last day, or null for none and for a value that is not a period. */
function period(d: ProjectDates): { start: string; end: string } | null {
  const p = parseSector(d.sector)
  return p ? periodRange(p) : null
}

/** The days `d` occupies: its dates (one alone is that day), or with none its sector's period. */
export function spanOf(d: ProjectDates): { from: string; to: string } | null {
  if (!d.start && !d.deadline) {
    const p = period(d)
    return p ? { from: p.start, to: p.end } : null
  }
  return { from: d.start || d.deadline, to: d.deadline || d.start }
}

/** Whether `d` sits within `parent`: an unplaced project always fits, an unset side of the parent sets no bound. */
export function inside(d: ProjectDates, parent: ProjectDates): boolean {
  const own = spanOf(d)
  if (!own) return true
  const p = !parent.start && !parent.deadline ? period(parent) : null
  const lo = p ? p.start : parent.start, hi = p ? p.end : parent.deadline
  return (!lo || own.from >= lo) && (!hi || own.to <= hi)
}

/** The dates as words: "1 Jan – 31 Mar", "From 1 Jan", "Due 31 Mar", with none the period "Q1 2027 (Jan – Mar)", or ''. */
export function datesText(d: ProjectDates): string {
  if (!d.start && !d.deadline) {
    const p = parseSector(d.sector)
    return p ? `${periodName(p, '')} (${periodDates(p)})` : ''
  }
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
 * Why `dates` cannot be stored on project `id` against its stored parent and sub-projects, or null.
 * `ahead` lays changes about to be written over the stored rows (a reversal that also puts a project
 * back under its old parent, or restores a relative's dates: PR 166 review), so the rule is checked
 * against the graph as it will be.
 */
export async function storedProblem(id: string, dates: ProjectDates, ahead?: ReadonlyMap<string, Partial<Project>>): Promise<string | null> {
  const all = (await db.projects.toArray()).map((p) => (ahead?.has(p.id) ? { ...p, ...ahead.get(p.id) } as Project : p)).filter((p) => !p.deleted_at)
  const p = all.find((x) => x.id === id)
  if (!p) return null
  const parent = p.parent_id ? all.find((x) => x.id === p.parent_id) : undefined
  const children = all.filter((c) => c.parent_id === id).map((c) => ({ name: c.name, dates: datesOf(c) }))
  return datesProblem(dates, parent ? datesOf(parent) : null, children)
}
