// Activity actions (OpenSpec change activities, task 3.2): logs with Undo, day totals, effects.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { dayTotals, liveEffects } from './activities'
import { addEffect, editActivityLog, createActivity, deleteActivity, logActivity, removeEffect, setDayTotal } from './activityActions'
import { db, useDatabase } from './db'
import { createTask, getDeviceId, resetDeviceId } from './ops'
import { tallyId } from './habitAmounts'
import { redoBatch, undoBatch } from './undo'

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

  it('undoing the first log of a day after a second keeps the second (PR #80 review)', async () => {
    const choc = await createActivity({ title: 'Chocolate', unit: 'g', serving: 20 })
    const first = await logActivity(choc, undefined, { today })
    await logActivity(choc, undefined, { today })
    const undone = await undoBatch(first!.entry.id)
    expect(undone.skipped).toEqual([])
    expect(await total(choc)).toBe(20)
  })

  it('undoing both logs of a day newest first leaves nothing (PR #80 review)', async () => {
    const choc = await createActivity({ title: 'Chocolate', unit: 'g', serving: 20 })
    const first = await logActivity(choc, undefined, { today })
    const second = await logActivity(choc, undefined, { today })
    expect((await undoBatch(second!.entry.id)).skipped).toEqual([])
    expect((await undoBatch(first!.entry.id)).skipped).toEqual([])
    expect(await total(choc)).toBe(0)
  })

  it('after Undo and Redo of the second log, undoing the first keeps it (PR #80 review)', async () => {
    const choc = await createActivity({ title: 'Chocolate', unit: 'g', serving: 20 })
    const first = await logActivity(choc, undefined, { today })
    const second = await logActivity(choc, undefined, { today })
    await undoBatch(second!.entry.id)
    await redoBatch(second!.entry.id)
    expect((await undoBatch(first!.entry.id)).skipped).toEqual([])
    expect(await total(choc)).toBe(20)
  })

  it('an Undo and a log at the same moment are never lost (PR #80 review)', async () => {
    const choc = await createActivity({ title: 'Chocolate', unit: 'g', serving: 20 })
    const first = await logActivity(choc, undefined, { today })
    const [undone] = await Promise.all([undoBatch(first!.entry.id), logActivity(choc, undefined, { today })])
    expect(undone.skipped).toEqual([])
    expect(await total(choc)).toBe(20)
  })

  it('a log after another tab\'s later write is stamped after it (PR #80 review)', async () => {
    const choc = await createActivity({ title: 'Chocolate', unit: 'g', serving: 20 })
    // Another tab sharing this device wrote with a clock well ahead of this tab's.
    const ahead = Date.now() + 3_600_000
    await db.meta.put({ key: 'hlc', value: ahead })
    await db.habitTallies.put({ id: tallyId(choc, today, await getDeviceId()), series_id: choc, date: today, device: await getDeviceId(), count: 20, created_at: ahead, deleted_at: null, _clock: { count: { ts: ahead, device: await getDeviceId() } } } as never)
    // An unrelated edit in this tab, whose clock lags, does not lower the stored stamp.
    await createTask({ title: 'Unrelated' })
    await logActivity(choc, undefined, { today })
    expect(await total(choc)).toBe(40)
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

it('edits, moves, removes and restores one completion without changing another', async () => {
  const run = await createActivity({ title: 'Run', unit: 'km', serving: 5 })
  await logActivity(run, undefined, { today, note: 'First' })
  await logActivity(run, undefined, { today, note: 'Second' })
  const row = (await db.habitTallies.toArray()).find((x) => x.note === 'First')!
  const yesterday = '2026-12-14'
  expect(await editActivityLog(row, { date: '2026-12-16', amount: 8, note: '' }, today)).toBeNull()
  const moved = await editActivityLog(row, { date: yesterday, amount: 8, note: 'Hills' }, today)
  expect(await total(run)).toBe(5)
  expect(await total(run, yesterday)).toBe(8)
  const hills = (await db.habitTallies.toArray()).find((x) => x.note === 'Hills')!
  const removed = await editActivityLog(hills, null, today)
  expect(await total(run, yesterday)).toBe(0)
  await undoBatch(removed!.entry.id)
  expect(await total(run, yesterday)).toBe(8)
  await undoBatch(moved!.entry.id)
  expect(await total(run)).toBe(10)
  expect(await total(run, yesterday)).toBe(0)
  await editActivityLog(row, { date: today, amount: 6, note: '' }, today)
  expect(await total(run)).toBe(11)
  expect((await db.habitTallies.get(row.id))?.note).toBe('')
})
it('clears fractional entries without leaving any residue', async () => {
  const id = await createActivity({ title: 'Run', unit: 'km', serving: 1 })
  for (const [i, add] of [0.3, 0.2, 0.1].entries()) await logActivity(id, { add }, { today, now: i + 1 })
  await setDayTotal(id, today, 0, { today })
  expect(await total(id)).toBe(0)
  expect((await db.habitTallies.toArray()).every((row) => row.count === 0)).toBe(true)
})
