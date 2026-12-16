// Activity actions (OpenSpec change activities, task 3.2): logs with Undo, day totals, effects.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { dayTotals, liveEffects } from './activities'
import { addEffect, createActivity, deleteActivity, logActivity, removeEffect, setDayTotal } from './activityActions'
import { db, useDatabase } from './db'
import { getDeviceId, resetDeviceId } from './ops'
import { undoBatch } from './undo'

const today = '2026-12-15'
let n = 0
beforeEach(async () => {
  useDatabase(`activities-${n++}`)
  resetDeviceId()
  await getDeviceId()
})

const total = async (id: string, date = today) => dayTotals(id, await db.habitTallies.toArray()).get(date) ?? 0
const effects = async () => liveEffects(await db.effects.toArray(), new Map((await db.tasks.toArray()).map((x) => [x.id, x])))

describe('activity actions', () => {
  it('one tap logs the usual serving; Undo takes it back', async () => {
    const choc = await createActivity({ title: 'Chocolate', unit: 'g', serving: 20 })
    const first = await logActivity(choc, undefined, { today })
    expect(first?.label).toBe('Logged 20 g Chocolate')
    const second = await logActivity(choc, { add: 45 }, { today })
    expect(await total(choc)).toBe(65)
    await undoBatch(second!.entry.id)
    expect(await total(choc)).toBe(20)
  })

  it('logs at the same moment each count, and each Undo takes back its own (PR #78 review)', async () => {
    const choc = await createActivity({ title: 'Chocolate', unit: 'g', serving: 20 })
    const [a, b] = await Promise.all([logActivity(choc, undefined, { today }), logActivity(choc, undefined, { today })])
    expect(await total(choc)).toBe(40)
    await undoBatch(b!.entry.id)
    expect(await total(choc)).toBe(20)
    expect(a).toBeTruthy()
  })

  it('a day\'s total can be changed and cleared, never below zero', async () => {
    const takeaway = await createActivity({ title: 'Takeaway', unit: '£', serving: 14 })
    await logActivity(takeaway, undefined, { today: today, date: '2026-12-14' })
    await setDayTotal(takeaway, '2026-12-14', 28, { today })
    expect(await total(takeaway, '2026-12-14')).toBe(28)
    await setDayTotal(takeaway, '2026-12-14', -3, { today })
    expect(await total(takeaway, '2026-12-14')).toBe(0)
    expect(await logActivity(takeaway, { add: 0 }, { today })).toBeNull()
  })

  it('a trashed activity\'s effects are hidden and come back on Undo', async () => {
    const takeaway = await createActivity({ title: 'Takeaway', unit: '£', serving: 14 })
    await addEffect(takeaway, { kind: 'measure', id: 'spend' }, 14)
    expect((await effects()).map((e) => e.amount)).toEqual([14])
    const del = await deleteActivity({ id: takeaway, title: 'Takeaway' })
    expect(await effects()).toEqual([])
    await undoBatch(del!.entry.id)
    expect((await effects()).map((e) => e.target_id)).toEqual(['spend'])
    const removed = await removeEffect((await effects())[0].id)
    expect(await effects()).toEqual([])
    await undoBatch(removed!.entry.id)
    expect(await effects()).toHaveLength(1)
  })
})
