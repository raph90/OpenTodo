// Sections of the Activities and Measures tabs (OpenSpec change tracker-sections): a personal,
// synced entity with a name and an order, kept while empty. An activity (a habit task) or a
// measure names its section in tracker_section_id; null, or a deleted section, is "No section".
import { applyBatch } from './undo'
import { toProposed } from './bulk'
import { db } from './db'
import { planStep } from './ordering'
import { getDeviceId, mutateMany } from './ops'
import { uuid } from './ids'
import { t } from './i18n'
import type { Measure, Task, TrackerSection } from './types'

export type TrackerTab = 'activities' | 'measures'
const ITEM = { activities: 'task', measures: 'measure' } as const

/** Adds a section at the end of the tab's list; returns its id. */
/** The server takes at most 140 characters of a name (tracker_section.name): longer is cut here, not refused at sync. */
const clip = (name: string) => [...name.trim()].slice(0, 140).join('')

export async function createTrackerSection(tab: TrackerTab, name: string, now = Date.now()): Promise<string> {
  const id = uuid()
  const last = (await db.trackerSections.toArray()).filter((s) => !s.deleted_at && s.tab === tab).reduce((m, s) => Math.max(m, s.position), 0)
  await mutateMany([{ entity: 'tracker_section', entityId: id, patch: { name: clip(name), tab, position: Math.max(last + 1, now), created_at: now, deleted_at: null } }])
  return id
}

export function renameTrackerSection(id: string, name: string): Promise<void> {
  return mutateMany([{ entity: 'tracker_section', entityId: id, patch: { name: clip(name) } }])
}

/**
 * Moves a section one place up or down the tab's list, as a project's sections move (planStep): sections
 * at the same place (made offline on two devices) get places of their own in the same batch.
 */
export async function moveTrackerSection(id: string, by: -1 | 1): Promise<void> {
  const s = await db.trackerSections.get(id)
  if (!s) return
  const list = (await db.trackerSections.toArray()).filter((x) => !x.deleted_at && x.tab === s.tab)
  const plan = planStep(list, id, by)
  if (plan) await mutateMany(plan.map((c) => ({ entity: 'tracker_section' as const, entityId: c.id, patch: { position: c.position } })))
}

/** Deletes a section with Undo: its items move to No section in the same batch. Returns the undo entry's id. */
export async function deleteTrackerSection(s: Pick<TrackerSection, 'id' | 'name' | 'tab'>, now = Date.now()): Promise<string | null> {
  await getDeviceId()
  const tab = s.tab as TrackerTab
  const items: { id: string; tracker_section_id?: string | null }[] = tab === 'measures' ? await db.measures.toArray() : await db.tasks.toArray()
  const members = items.filter((x) => x.tracker_section_id === s.id)
  const entry = await applyBatch(await toProposed([
    ...members.map((x) => ({ entity: ITEM[tab], entityId: x.id, patch: { tracker_section_id: null } })),
    { entity: 'tracker_section', entityId: s.id, patch: { deleted_at: now } },
  ]), { source: 'action', label: t('Deleted {title}', { title: s.name }) })
  return entry?.id ?? null
}

/**
 * Puts several activities or measures in a section, or in none (`name` names it for the toast), as one
 * batch with Undo (activities-select). Returns the undo entry's id and the toast's words.
 */
export async function setTrackerSections(tab: TrackerTab, ids: readonly string[], sectionId: string | null, name: string): Promise<{ undoId: string | null; label: string }> {
  await getDeviceId()
  const label = t('{n, plural, one {Moved # item to {section}} other {Moved # items to {section}}}', { n: ids.length, section: name })
  const entry = await applyBatch(await toProposed(ids.map((id) => ({ entity: ITEM[tab], entityId: id, patch: { tracker_section_id: sectionId } }))), { source: 'action', label })
  return { undoId: entry?.id ?? null, label }
}

/** Puts an activity or a measure in a section, or in none. */
export function setTrackerSection(tab: TrackerTab, itemId: string, sectionId: string | null): Promise<void> {
  return mutateMany([{ entity: ITEM[tab], entityId: itemId, patch: { tracker_section_id: sectionId } }])
}

/**
 * The tab's items under its sections, in the sections' order, each section listed even when empty,
 * then "No section" (items without a live section) when it has any.
 */
export function sectionGroups<T extends Pick<Task, 'id'> | Pick<Measure, 'id'>>(items: readonly (T & { tracker_section_id?: string | null })[], sections: readonly TrackerSection[]): { section: TrackerSection | null; items: T[] }[] {
  const live = new Set(sections.map((s) => s.id))
  const groups: { section: TrackerSection | null; items: T[] }[] = sections.map((section) => ({ section, items: items.filter((x) => x.tracker_section_id === section.id) }))
  const rest = items.filter((x) => !x.tracker_section_id || !live.has(x.tracker_section_id))
  if (rest.length) groups.push({ section: null, items: rest })
  return groups
}
