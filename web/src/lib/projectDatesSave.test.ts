import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { createProject, resetDeviceId } from './ops'
import { datesOf, inside, setProjectDates } from './projectDates'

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
