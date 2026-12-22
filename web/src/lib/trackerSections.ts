// Sections of the Activities and Measures tabs (OpenSpec change tracker-sections): a personal,
// synced entity with a name and an order, kept while empty. An activity (a habit task) or a
// measure names its section in tracker_section_id; null, or a deleted section, is "No section".
import { applyBatch } from './undo'
import { toProposed } from './bulk'
import { db } from './db'
import { getDeviceId, mutateMany } from './ops'
import { uuid } from './ids'
import { t } from './i18n'
import type { Measure, Task, TrackerSection } from './types'

export type TrackerTab = 'activities' | 'measures'
const ITEM = { activities: 'task', measures: 'measure' } as const

/** Adds a section at the end of the tab's list; returns its id. */
export async function createTrackerSection(tab: TrackerTab, name: string, now = Date.now()): Promise<string> {
  const id = uuid()
  const last = (await db.trackerSections.toArray()).filter((s) => !s.deleted_at && s.tab === tab).reduce((m, s) => Math.max(m, s.position), 0)
  await mutateMany([{ entity: 'tracker_section', entityId: id, patch: { name: name.trim(), tab, position: Math.max(last + 1, now), created_at: now, deleted_at: null } }])
  return id
}

export function renameTrackerSection(id: string, name: string): Promise<void> {
  return mutateMany([{ entity: 'tracker_section', entityId: id, patch: { name: name.trim() } }])
}

/** Moves a section one place up or down the tab's list, swapping positions with its neighbour. */
export async function moveTrackerSection(id: string, by: -1 | 1): Promise<void> {
  const all = await db.trackerSections.get(id)
  if (!all) return
  const list = (await db.trackerSections.orderBy('position').toArray()).filter((s) => !s.deleted_at && s.tab === all.tab)
  const i = list.findIndex((s) => s.id === id), j = i + by
  if (i < 0 || j < 0 || j >= list.length) return
  await mutateMany([
    { entity: 'tracker_section', entityId: list[i].id, patch: { position: list[j].position } },
    { entity: 'tracker_section', entityId: list[j].id, patch: { position: list[i].position } },
  ])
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
