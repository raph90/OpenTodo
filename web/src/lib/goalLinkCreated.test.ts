// A live goal link keeps when it was made when its weight changes (review of #68): a goal's
// trend reads links made since the comparison day as new evidence.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { createGoal, removeGoalLink, setGoalLink } from './goalActions'
import { resetDeviceId } from './ops'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
})

describe('a goal link\'s creation time', () => {
  it('stays when the weight changes, and is new once removed and linked again', async () => {
    const g = await createGoal({ title: 'Ship', start_date: null, target_date: null }, 1)
    const id = await setGoalLink(g, 'project', 'p1', 1, 1000)
    await setGoalLink(g, 'project', 'p1', 3, 5000)
    expect(await db.goalLinks.get(id)).toMatchObject({ weight: 3, created_at: 1000 })
    await removeGoalLink(id, 6000)
    await setGoalLink(g, 'project', 'p1', 1, 7000)
    expect((await db.goalLinks.get(id))?.created_at).toBe(7000)
  })
})
