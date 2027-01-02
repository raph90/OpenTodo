// Stat actions (OpenSpec change stats, tasks 1.2 and 2.5): stats and their effects through the op log, with Undo.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { getDeviceId, resetDeviceId } from './ops'
import { addStatMember, setStatMemberWeight, addStatHold, addStatEffect, bandsInOrder, createStat, deleteStat, updateStat } from './statActions'
import { bandOf, statLevels } from './statLevel'
import { undoBatch } from './undo'

let n = 0
beforeEach(async () => {
  useDatabase(`stats-${n++}`)
  resetDeviceId()
  await getDeviceId()
})

describe('stat actions', () => {
  it('undo restores the previous rolling window without losing the source', async () => {
    const id = await createStat({ title: 'Rate', kind: 'measured', activity_id: 'veg', window_days: 14, zero: 0, hundred: 3 })
    const undo = await updateStat(id, { window_days: 7 })
    expect((await db.stats.get(id))!.window_days).toBe(7)
    expect(undo).toBeTruthy()
    await undoBatch(undo!)
    expect(await db.stats.get(id)).toMatchObject({ activity_id: 'veg', window_days: 14 })
  })

  it('a new stat reads 50 and OK, and lasts weeks', async () => {
    const id = await createStat({ title: ' Nutrition ' })
    const s = (await db.stats.get(id))!
    expect(s).toMatchObject({ title: 'Nutrition', kind: 'effort', baseline: 50, lasts: 'weeks', band_bad: 20, band_excellent: 80, deleted_at: null })
    const level = statLevels(s, '2026-12-16', '2026-12-16', new Map()).at(-1)!.level
    expect(level).toBe(50)
    expect(bandOf(level, s)).toBe('ok')
  })

  it('refuses bands out of order, and takes rising ones', async () => {
    const id = await createStat({ title: 'Focus' })
    expect(bandsInOrder([30, 70, 50, 90])).toBe(false)
    expect(() => updateStat(id, { band_bad: 30, band_ok: 70, band_good: 50, band_excellent: 90 })).toThrow()
    await updateStat(id, { band_bad: 30, band_ok: 50, band_good: 70, band_excellent: 90 })
    expect(bandOf(61, (await db.stats.get(id))!)).toBe('ok')
  })

  it('Undo restores a deleted stat, and its effects with it', async () => {
    const id = await createStat({ title: 'Nutrition' })
    const effect = await addStatEffect(id, { kind: 'activity', id: 'pizza' }, { trigger: '', amount: -3 })
    const undo = await deleteStat({ id, title: 'Nutrition' })
    expect((await db.stats.get(id))!.deleted_at).not.toBeNull()
    // The effect row stays; a deleted stat is not read, so it does nothing.
    expect((await db.effects.get(effect))!.deleted_at).toBeNull()
    await undoBatch(undo!)
    expect((await db.stats.get(id))!.deleted_at).toBeNull()
    expect(await db.effects.get(effect)).toMatchObject({ target_kind: 'stat', target_id: id, amount: -3, deleted_at: null })
  })

  it('adds an effect with a trigger and a cap; stats keep the order they were made in', async () => {
    const a = await createStat({ title: 'A' }, 1000)
    const b = await createStat({ title: 'B' }, 1001)
    const e = await addStatEffect(a, { kind: 'label', id: 'admin' }, { trigger: 'overdue', amount: -1, cap: -5 })
    expect(await db.effects.get(e)).toMatchObject({ source_kind: 'label', trigger: 'overdue', amount: -1, cap: -5, threshold: 0 })
    expect((await db.stats.orderBy('position').toArray()).map((s) => s.id)).toEqual([a, b])
  })
})

it('creates a measured stat and adds a holding action without points', async () => {
  const id = await createStat({ title: 'Strength', kind: 'measured', measure_id: 'squat', zero: 60, hundred: 90 })
  expect(await db.stats.get(id)).toMatchObject({ kind: 'measured', zero: 60, hundred: 90, band_bad: 25, band_excellent: 100 })
  const effect = await addStatHold(id, { kind: 'habit', id: 'gym' })
  expect(await db.effects.get(effect)).toMatchObject({ source_id: 'gym', target_id: id, holds: true, amount: 0 })
})

it('rejects indirect membership loops and changes a weight through ops', async () => {
  const a = await createStat({ title: 'A', kind: 'composite' })
  const b = await createStat({ title: 'B', kind: 'composite' })
  const link = await addStatMember(a, b, 2)
  await expect(addStatMember(b, a, 1)).rejects.toThrow()
  await setStatMemberWeight(link, 5)
  expect(await db.effects.get(link)).toMatchObject({ weight: 5, source_id: b, target_id: a })
})
