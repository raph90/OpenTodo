import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'
import { mockFetch } from '../ui/test-utils'
import { db, useDatabase } from './db'
import { createProject, resetDeviceId } from './ops'
import { undoBatch } from './undo'
import { datesOf, projectRow, roadmapEditor, setProjectDates } from './projectDates'
import { inside } from './projectDatesRule'

// Saving project dates on the device (OpenSpec change project-dates; PR #159 review): the
// read, the rule and the write are one transaction.

let n = 0
beforeEach(() => {
  useDatabase(`pdates-${Date.now()}-${n++}`)
  resetDeviceId()
})

it('a parent and its sub-project saved at once cannot both pass against the old dates', async () => {
  const parent = await createProject({ name: 'Launch' })
  const child = await createProject({ name: 'Site', parent_id: parent })
  await setProjectDates(parent, { start: '', deadline: '2027-03-31' })
  await setProjectDates(child, { start: '', deadline: '2027-02-01' })
  // Each passes alone; together the child would end after its parent.
  const results = await Promise.allSettled([
    setProjectDates(parent, { start: '', deadline: '2027-03-01' }),
    setProjectDates(child, { start: '', deadline: '2027-03-15' }),
  ])
  expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1)
  const [p, c] = await Promise.all([db.projects.get(parent), db.projects.get(child)])
  expect(inside(datesOf(c!), datesOf(p!))).toBe(true)
})

it('writes only the date that changes, as one step of undo history (PR #162 review)', async () => {
  const p = await createProject({ name: 'Launch' })
  await setProjectDates(p, { start: '2027-01-01', deadline: '2027-03-31' })
  const ops = async () => (await db.outbox.toArray()).filter((o) => o.entityId === p).map((o) => o.field)
  const before = (await ops()).length
  const r = await setProjectDates(p, { start: '2027-01-01', deadline: '2027-04-30' })
  expect((await ops()).slice(before)).toEqual(['deadline'])
  expect(r.entry).not.toBeNull()
  await undoBatch(r.entry!.id)
  expect((await db.projects.get(p))!.deadline).toBe('2027-03-31')
})

it("a shared project asks the server, which sees sub-projects this device does not hold (PR #162 review)", async () => {
  const p = await createProject({ name: 'Launch' })
  await db.memberships.put({ projectId: p, role: 'admin', ownerId: 'someone', members: [] })
  const asked: string[] = []
  mockFetch((method, path, init) => {
    if (method !== 'POST' || !path.endsWith('/dates-check')) return undefined
    asked.push(String(init?.body))
    return { problem: 'The dates must hold the sub-project another person keeps.' }
  })
  try {
    await expect(setProjectDates(p, { start: '', deadline: '2027-03-31' })).rejects.toThrow('another person keeps')
    expect(asked).toEqual([JSON.stringify({ start_date: null, deadline: '2027-03-31', sector: null })])
    expect((await db.projects.get(p))!.deadline ?? null).toBeNull()
  } finally {
    vi.unstubAllGlobals()
  }
})

it("undoing a shared project's dates asks the server too, and skips a reversal it refuses (PR 166 review)", async () => {
  const p = await createProject({ name: 'Launch' })
  await setProjectDates(p, { start: '', deadline: '2027-03-31' })
  await db.memberships.put({ projectId: p, role: 'admin', ownerId: 'someone', members: [] })
  let refuse = false
  const asked: string[] = []
  mockFetch((method, path, init) => {
    if (method !== 'POST' || !path.endsWith('/dates-check')) return undefined
    asked.push(String(init?.body))
    return { problem: refuse ? 'The deadline must come after the sub-project another person keeps.' : null }
  })
  try {
    const r = await setProjectDates(p, { deadline: '2027-06-30' })
    // A private sub-project due in May arrives on the server only; undo would end the parent in March.
    refuse = true
    const u = await undoBatch(r.entry!.id)
    expect(asked.at(-1)).toBe(JSON.stringify({ start_date: null, deadline: '2027-03-31', sector: null }))
    expect(u.skipped).toEqual(['Launch'])
    expect((await db.projects.get(p))!.deadline).toBe('2027-06-30')
  } finally {
    vi.unstubAllGlobals()
  }
})

it("undoing a move puts a project back under its old parent only if its dates still fit there (PR 166 review)", async () => {
  const { apply } = await import('./undoActions')
  const a = await createProject({ name: 'Launch' })
  const b = await createProject({ name: 'Later' })
  const site = await createProject({ name: 'Site', parent_id: a })
  await setProjectDates(a, { start: '', deadline: '2027-06-30' })
  await setProjectDates(site, { start: '', deadline: '2027-05-31' })
  const move = await apply([{ entity: 'project', entityId: site, patch: { parent_id: b } }], 'Moved')
  // With Site gone, Launch can end in April.
  await setProjectDates(a, { deadline: '2027-04-30' })
  const u = await undoBatch(move.entry!.id)
  expect(u.skipped).toEqual(['Site'])
  expect((await db.projects.get(site))!.parent_id).toBe(b)
})

it("a reversal refused for one project is left out of the graph the others are checked against (PR 166 review)", async () => {
  const { apply } = await import('./undoActions')
  const launch = await createProject({ name: 'Launch' })
  const site = await createProject({ name: 'Site', parent_id: launch })
  const copy = await createProject({ name: 'Copy', parent_id: site })
  await setProjectDates(launch, { start: '', deadline: '2027-03-31' })
  await setProjectDates(site, { start: '', deadline: '2027-02-28' })
  const later = await apply([
    { entity: 'project', entityId: launch, patch: { deadline: '2027-06-30' } },
    { entity: 'project', entityId: site, patch: { deadline: '2027-05-31' } },
  ], 'Later')
  // Copy now ends in April: Site cannot go back to February, so Launch cannot go back to March either.
  await setProjectDates(copy, { deadline: '2027-04-30' })
  const u = await undoBatch(later.entry!.id)
  expect([...u.skipped].sort()).toEqual(['Launch', 'Site'])
  const [l, s] = await Promise.all([db.projects.get(launch), db.projects.get(site)])
  expect([l!.deadline, s!.deadline]).toEqual(['2027-06-30', '2027-05-31'])
})

it("undoing the trash of a sub-project revives it only if its dates still fit its parent's (PR 166 review)", async () => {
  const { apply } = await import('./undoActions')
  const launch = await createProject({ name: 'Launch' })
  const site = await createProject({ name: 'Site', parent_id: launch })
  await setProjectDates(launch, { start: '', deadline: '2027-06-30' })
  await setProjectDates(site, { start: '', deadline: '2027-05-31' })
  const trash = await apply([{ entity: 'project', entityId: site, patch: { deleted_at: Date.now() } }], 'Trashed')
  // With Site in the Trash, Launch can end in March.
  await setProjectDates(launch, { deadline: '2027-03-31' })
  const u = await undoBatch(trash.entry!.id)
  expect(u.skipped).toEqual(['Site'])
  expect((await db.projects.get(site))!.deleted_at).toBeTruthy()
})

// project-sectors: a sector is saved beside the dates, refused outside the parent's period, and
// places an undated project on the roadmap; a move of that bar fixes both its ends.
it('plans a sub-project by a time sector inside its parent\'s', async () => {
  const house = await createProject({ name: 'House' })
  const kitchen = await createProject({ name: 'Kitchen', parent_id: house })
  await setProjectDates(house, { sector: '2027-Q1' })
  const r = await setProjectDates(kitchen, { sector: '2027-03' })
  expect(r.entry).not.toBeNull()
  await expect(setProjectDates(kitchen, { sector: '2027-04' })).rejects.toThrow('Q1 2027')
  const row = projectRow((await db.projects.get(kitchen))!)
  expect([row.start, row.due?.date, row.deadline]).toEqual(['2027-03-01', '2027-03-31', null])
  await undoBatch(r.entry!.id)
  expect((await db.projects.get(kitchen))!.sector).toBe('')
  await setProjectDates(kitchen, { sector: '2027-03' })
  await roadmapEditor(new Set([kitchen]), () => true).write(kitchen, { deadline: '2027-03-20' })
  const k = (await db.projects.get(kitchen))!
  expect([k.start_date, k.deadline, k.sector]).toEqual(['2027-03-01', '2027-03-20', '2027-03'])
})
