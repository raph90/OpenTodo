// Sections of the Activities and Measures tabs (OpenSpec change tracker-sections).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createActivity } from './activityActions'
import { db, useDatabase } from './db'
import { createMeasure } from './measureActions'
import { getDeviceId, resetDeviceId } from './ops'
import { createTrackerSection, deleteTrackerSection, moveTrackerSection, renameTrackerSection, sectionGroups, setTrackerSection } from './trackerSections'
import { undoBatch } from './undo'
import { compareByPosition } from './ordering'

let n = 0
beforeEach(async () => {
  useDatabase(`tracker-sections-${n++}`)
  resetDeviceId()
  await getDeviceId()
})

const live = async (tab: string) => (await db.trackerSections.orderBy('position').toArray()).filter((s) => !s.deleted_at && s.tab === tab)

describe('tracker sections', () => {
  it('adds sections in order per tab, renames and reorders them', async () => {
    const food = await createTrackerSection('activities', ' Food ')
    const work = await createTrackerSection('activities', 'Work')
    await createTrackerSection('measures', 'Body')
    expect((await live('activities')).map((s) => s.name)).toEqual(['Food', 'Work'])
    await renameTrackerSection(food, 'Eating')
    await moveTrackerSection(work, -1)
    expect((await live('activities')).map((s) => s.name)).toEqual(['Work', 'Eating'])
    await moveTrackerSection(work, -1)
    expect((await live('activities')).map((s) => s.name)).toEqual(['Work', 'Eating'])
    expect((await live('measures')).map((s) => s.name)).toEqual(['Body'])
  })

  it('groups items under their sections, empty ones kept, the rest under No section last', async () => {
    const a = await createTrackerSection('activities', 'A')
    const b = await createTrackerSection('activities', 'B')
    const sections = await live('activities')
    const items = [{ id: '1', tracker_section_id: b }, { id: '2', tracker_section_id: null }, { id: '3', tracker_section_id: 'gone' }]
    expect(sectionGroups(items, sections).map((g) => [g.section?.id ?? null, g.items.map((x) => x.id)])).toEqual([[a, []], [b, ['1']], [null, ['2', '3']]])
    expect(sectionGroups([{ id: '1', tracker_section_id: a }], sections).map((g) => g.section?.id ?? null)).toEqual([a, b])
  })

  it('deleting a section moves its items to No section in one batch; Undo puts both back', async () => {
    const s = await createTrackerSection('activities', 'Food')
    const choc = await createActivity({ title: 'Chocolate', unit: 'g', serving: 20 })
    await setTrackerSection('activities', choc, s)
    const m = await createMeasure({ title: 'Weight', unit: 'kg', kind: 'read', format: 'number', places: 1, direction: 'down' })
    const body = await createTrackerSection('measures', 'Body')
    await setTrackerSection('measures', m, body)
    expect((await db.measures.get(m))!.tracker_section_id).toBe(body)
    const undo = await deleteTrackerSection({ id: s, name: 'Food', tab: 'activities' })
    expect((await db.tasks.get(choc))!.tracker_section_id).toBeNull()
    expect(await live('activities')).toHaveLength(0)
    expect((await db.measures.get(m))!.tracker_section_id).toBe(body)
    await undoBatch(undo!)
    expect((await db.tasks.get(choc))!.tracker_section_id).toBe(s)
    expect((await live('activities')).map((x) => x.id)).toEqual([s])
  })
})

it('moves a section past one at the same place, and cuts a name at 140 characters (tracker-sections)', async () => {
  const a = await createTrackerSection('activities', 'A', 100)
  const b = await createTrackerSection('activities', 'B', 100)
  // Made offline on two devices: both at the same place.
  await db.trackerSections.update(b, { position: (await db.trackerSections.get(a))!.position })
  const order = async () => (await db.trackerSections.toArray()).filter((s) => !s.deleted_at).sort(compareByPosition).map((s) => s.id)
  const before = await order()
  await moveTrackerSection(before[1], -1)
  expect(await order()).toEqual([before[1], before[0]])
  await renameTrackerSection(a, 'x'.repeat(200))
  expect((await db.trackerSections.get(a))!.name).toHaveLength(140)
})
