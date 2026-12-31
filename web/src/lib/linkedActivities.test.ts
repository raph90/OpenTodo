import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { dayTotals, activityGoalValues } from './activities'
import { createActivity, editActivityLog, logActivity, removeEffect, setDayTotal } from './activityActions'
import { previewLink, saveLink, linkInputs } from './activityLinkActions'
import { effectiveTallies, linkedSource, linkConfig, linkId, linkReview } from './linkedActivities'
import { db, useDatabase } from './db'
import { resetDeviceId } from './ops'
import { redoBatch, undoBatch } from './undo'
import { OP_DEFAULTS } from '../generated/opSchema'
import { statViews } from './statViews'
import type { Effect, HabitTally, Stat } from './types'

const today = '2026-12-15'
const yesterday = '2026-12-14'
let cake: string, sugar: string, third: string
let n = 0
beforeEach(async () => {
  useDatabase(`linked-activities-${n++}`)
  resetDeviceId()
  const make = (title: string) => createActivity({ title, unit: 'g', serving: 1 })
  cake = await make('Cake')
  sugar = await make('Sugar')
  third = await make('Third')
})
const read = async () => {
  const { tasks, effects, tallies } = await linkInputs(cake, sugar, third)
  return effectiveTallies(tasks, effects, tallies)
}
const total = async (id: string, date = today) => dayTotals(id, await read()).get(date) ?? 0
const draft = () => ({ source: cake, target: sugar, amount: 1 })
const log = (id: string, add = 1) => logActivity(id, { add }, { today })

it.each(['{"matches":[]}', '{"matches":{"x":null}}', '{"separate":[]}', '{"separate":{"x":null}}',
  '{"separate":{"x":[null]}}', '{"matches":null}', '{"per":null}', '{"separate":{"x":"id"}}'])('ignores malformed rules: %s', (activity_link) => {
  expect(linkConfig({ amount: 1, activity_link } as Effect)).toBeNull()
})

it('counts entries once, never cascades, and keeps the source identity across edits and Undo', async () => {
  await log(cake, 150)
  await saveLink((await previewLink(draft()))!, {})
  await saveLink((await previewLink({ ...draft(), target: third, per: 50, amount: 4 }))!, {})
  await saveLink((await previewLink({ ...draft(), source: sugar, target: third }))!, {})
  expect(await total(sugar)).toBe(1)
  expect(await total(third)).toBe(12)
  const row = (await db.habitTallies.toArray())[0]
  const linked = (await read()).find((x) => x.series_id === sugar)!
  expect(linkedSource(linked)?.id).toBe(row.id)
  const edit = await editActivityLog(row, { date: yesterday, amount: 50, note: '' }, today)
  expect(await total(third)).toBe(0)
  expect(await total(third, yesterday)).toBe(4)
  expect((await read()).find((x) => x.series_id === sugar)?.id).toBe(linked.id)
  await undoBatch(edit!.entry.id)
  expect(await total(third)).toBe(12)
  await redoBatch(edit!.entry.id)
  expect(await total(third, yesterday)).toBe(4)
  await undoBatch(edit!.entry.id)
  expect(await total(third)).toBe(12)
  await setDayTotal(sugar, today, 3, { today })
  expect(await total(sugar)).toBe(3)
  await setDayTotal(sugar, today, 0, { today })
  expect(await total(sugar)).toBe(1)
  const { effects, tasks, tallies } = await linkInputs()
  const goal = { source_kind: 'activity', target_kind: 'goal', target_id: 'g', source_id: sugar, amount: 2 } as Effect
  expect(activityGoalValues('g', [...effects, goal], tasks, tallies).get(today)).toEqual([2])
  const stat = { ...OP_DEFAULTS.stat, id: 'rate', kind: 'measured', activity_id: sugar, zero: 0, hundred: 2, window_days: 1, _clock: {} } as Stat
  const [view] = statViews([stat], effects, { tasks, tallies, readings: new Map(), dayOf: () => today, projects: [], labels: [], measures: [] }, today, 1)
  expect(view.activityWindow?.amounts.get(today)).toBe(1)
  expect(view.summary.level).toBe(50)
})

it('refuses stale previews, matches a different amount explicitly, and never owns that entry', async () => {
  const source = await log(cake, 150)
  const stale = await previewLink(draft())
  await log(sugar, 3)
  expect(await saveLink(stale!, {})).toBeNull()
  const preview = (await previewLink(draft()))!
  const [row] = preview.rows
  expect(row.targets[0].count).toBe(3)
  expect(await saveLink(preview, {})).toBeNull()
  await saveLink(preview, { [row.id]: row.targets[0].id })
  expect(await total(sugar)).toBe(3)
  const unlinked = await removeEffect(linkId(cake, sugar))
  expect(await total(sugar)).toBe(3)
  await undoBatch(unlinked!.entry.id)
  await undoBatch(source!.entry.id)
  expect(await total(sugar)).toBe(3)
})

it.each(['total', 'entry'])('orders a corrected %s and its reversals after an older offline move', async (kind) => {
  await log(cake, 3)
  await saveLink((await previewLink({ ...draft(), per: 1 }))!, {})
  const [original] = await db.habitTallies.toArray()
  const correction = kind === 'total' ? await setDayTotal(cake, today, 0, { today })
    : await editActivityLog(original, { date: today, amount: 1, note: '' }, today)
  await db.habitTallies.put({ ...original, id: 'late', date: yesterday, log_origin: original.id, log_revision: 1 })
  const check = async (expected: number) => {
    expect(await total(cake, yesterday)).toBe(0)
    expect(await total(sugar, yesterday)).toBe(0)
    expect(await total(cake)).toBe(expected)
    expect(await total(sugar)).toBe(expected)
  }
  await check(kind === 'total' ? 0 : 1)
  await undoBatch(correction!.entry.id)
  await check(3)
  await redoBatch(correction!.entry.id)
  await check(kind === 'total' ? 0 : 1)
})

it('keeps an undone creation hidden when an offline move arrives before Redo', async () => {
  await saveLink((await previewLink(draft()))!, {})
  const created = await log(cake)
  const [original] = await db.habitTallies.toArray()
  await undoBatch(created!.entry.id)
  await db.habitTallies.put({ ...original, id: 'late', date: yesterday, log_origin: original.id, log_revision: 1 })
  expect(await read()).toHaveLength(0)
  await redoBatch(created!.entry.id)
  expect(await total(cake)).toBe(1)
  expect(await total(sugar)).toBe(1)
})

it('keeps an explicit deletion of the original over an earlier offline move', async () => {
  await log(cake)
  await saveLink((await previewLink(draft()))!, {})
  const [original] = await db.habitTallies.toArray()
  const removed = await editActivityLog(original, null, today)
  await db.habitTallies.put({ ...original, id: 'late', date: yesterday, log_origin: original.id, log_revision: 1 })
  expect(await read()).toHaveLength(0)
  await undoBatch(removed!.entry.id)
  expect(await total(sugar)).toBe(1)
  await redoBatch(removed!.entry.id)
  expect(await read()).toHaveLength(0)
})

it('restores the original over a competing offline move on Undo and the winning move on Redo', async () => {
  await log(cake)
  await saveLink((await previewLink(draft()))!, {})
  const [original] = await db.habitTallies.toArray()
  const move = await editActivityLog(original, { date: yesterday, amount: 4, note: '' }, today)
  const moved = (await read()).find((row) => row.series_id === cake)!
  await db.habitTallies.put({ ...moved, id: 'late', date: '2026-12-13', log_revision: moved.log_revision! - 1 })
  await undoBatch(move!.entry.id)
  expect(await total(cake)).toBe(1)
  expect(await total(sugar)).toBe(1)
  await redoBatch(move!.entry.id)
  expect(await total(cake, yesterday)).toBe(4)
  expect(await total(sugar, yesterday)).toBe(1)
})

it('keeps a newer removal over an older move delivered late, with Undo and Redo', async () => {
  await log(cake)
  await saveLink((await previewLink(draft()))!, {})
  const [original] = await db.habitTallies.toArray()
  await editActivityLog(original, { date: yesterday, amount: 4, note: '' }, today)
  const moved = (await read()).find((row) => row.series_id === cake)!
  const removed = await editActivityLog(moved, null, today)
  const late = { ...moved, id: 'late', date: today, log_revision: moved.log_revision! - 1 }
  await db.habitTallies.put(late)
  expect(await read()).toHaveLength(0)
  expect(await editActivityLog(late, { date: today, amount: 5, note: '' }, today)).toBeNull()
  await undoBatch(removed!.entry.id)
  expect(await total(cake, yesterday)).toBe(4)
  expect(await total(sugar, yesterday)).toBe(1)
  await redoBatch(removed!.entry.id)
  expect(await read()).toHaveLength(0)
})

it('holds displaced matches and newly synced overlaps for review', async () => {
  await log(cake)
  await log(sugar)
  const preview = (await previewLink(draft()))!
  const [row] = preview.rows
  await saveLink(preview, { [row.id]: row.targets[0].id })
  const target = (await db.habitTallies.where('series_id').equals(sugar).first())!
  await editActivityLog(target, { date: yesterday, amount: 1, note: '' }, today)
  expect(await total(sugar)).toBe(0)
  const { tasks, effects, tallies } = await linkInputs()
  expect(linkReview(tasks, effects, tallies).has(effects[0].id)).toBe(true)
  const newLog = { ...target, series_id: cake, id: 'offline' }
  expect(dayTotals(sugar, effectiveTallies(tasks, effects, [...tallies, { ...target, id: 'other' }, newLog])).get(today)).toBe(1)
})

it('edits and unlinks an existing pair with Undo, leaving later manual entries independent', async () => {
  await log(cake, 150)
  const added = await saveLink((await previewLink(draft()))!, {})
  expect(added).toBeTruthy()
  const edit = (await previewLink({ ...draft(), edit: true, amount: 4, per: 50 }))!
  expect(edit.before).toBe(1)
  expect(edit.base).toBe(0)
  const changed = await saveLink(edit, {})
  expect(await total(sugar)).toBe(12)
  await undoBatch(changed!.entry.id)
  expect(await total(sugar)).toBe(1)
  await logActivity(sugar, { add: 3 }, { today, now: Date.now() + 1000 })
  expect(await total(sugar)).toBe(4)
  const unlink = await removeEffect(linkId(cake, sugar))
  expect(await total(sugar)).toBe(3)
  await undoBatch(unlink!.entry.id)
  expect(await total(sugar)).toBe(4)
})

it('requires an aggregate decision, rejects bad links and ignores concurrent cycles', async () => {
  await db.habitTallies.put({ id: 'old', series_id: cake, device: 'phone', date: today, count: 9, created_at: 1, deleted_at: null, _clock: {} } as HabitTally)
  const preview = (await previewLink(draft()))!
  expect(preview.rows[0].aggregate).toBe(true)
  expect(await saveLink(preview, {})).toBeNull()
  await saveLink(preview, { old: 'add' })
  expect(await total(sugar)).toBe(1)
  for (const patch of [{}, { target: cake }, { source: sugar, target: cake }, { target: third, per: 0 }, { target: third, amount: Infinity }]) {
    expect(await previewLink({ ...draft(), ...patch })).toBeNull()
  }
  const { tasks, effects, tallies } = await linkInputs()
  const back = { ...effects[0], id: linkId(sugar, cake), source_id: sugar, target_id: cake }
  const count = (links: Effect[]) => dayTotals(sugar, effectiveTallies(tasks, links, tallies)).get(today)
  expect(count([...effects, back])).toBeUndefined()
  expect(count([back, ...effects])).toBeUndefined()
  expect(count([...effects, ...effects])).toBe(1)
  expect(effectiveTallies(tasks.filter((t) => t.id !== cake), effects, tallies)).toHaveLength(1)
  const moved = { ...tallies[0], id: 'replacement', log_origin: 'old', log_revision: 5, date: yesterday }
  for (const rows of [[...tallies, moved], [moved, ...tallies, moved]]) {
    expect([...dayTotals(sugar, effectiveTallies(tasks, effects, rows))]).toEqual([[yesterday, 1]])
  }
  await db.habitTallies.put(moved)
  const removed = await editActivityLog(moved, null, today)
  expect(await total(sugar)).toBe(0)
  await undoBatch(removed!.entry.id)
  expect(await total(sugar, yesterday)).toBe(1)
})
