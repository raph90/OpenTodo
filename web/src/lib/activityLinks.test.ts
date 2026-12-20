import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'
import * as activityLinks from './activityLinks'
import { createActivity, editActivityLog, logActivity } from './activityActions'
import { dayTotals } from './activities'
import { applyChanges } from './assistant'
import { db, useDatabase } from './db'
import { changeAmount } from './habitActions'
import { checkInInstance } from './habitInstanceActions'
import { instanceId } from './habitInstances'
import { occurrenceId } from './ids'
import { actOnOccurrence } from './occurrenceActions'
import { applyOps, createProject, createTask, getDeviceId, mutateMany, resetDeviceId, updateTask } from './ops'
import { splitFromOccurrence } from './seriesSplitActions'
import { redoBatch, undoBatch } from './undo'
import { completeUndoable } from './undoActions'

const today = '2026-10-12'
let n = 0
let activity: string, habit: string
const total = async (id: string) => dayTotals(id, await db.habitTallies.toArray()).get(today) ?? 0
const link = (reverse: boolean) => mutateMany([{ entity: 'effect', entityId: 'link', patch: {
  source_kind: 'habit', source_id: habit, target_kind: 'activity', target_id: activity, trigger: reverse ? 'check_in' : '', created_at: 1,
} }])
beforeEach(async () => {
  useDatabase(`links-${n++}`)
  resetDeviceId()
  await getDeviceId()
  activity = await createActivity({ title: 'Gym', serving: 3, unit: 'sets' })
  habit = await createTask({ title: 'Lift', recurrence: 'every day', due: { date: today } })
  await updateTask(habit, { habit: true, habit_amount: 2 })
  await link(false)
})

it('keeps one serving per occurrence after a task split and undoes both actions independently', async () => {
  await db.meta.put({ key: 'userId', value: 'me' })
  const task = await createTask({ title: 'Walk', recurrence: 'every day', due: { date: today } })
  const link = activityLinks.taskActivityEdit(task, activity, 'me')
  await mutateMany([link])
  const split = await splitFromOccurrence(task, '2026-10-13', { title: 'Run' }, { today })
  expect(await total(activity)).toBe(0)
  const result = await completeUndoable(split!.id, true, { today, now: new Date(2026, 9, 12, 14).getTime() })
  expect(await total(activity)).toBe(3)
  await undoBatch(result.entry!.id)
  expect(await total(activity)).toBe(0)
  await undoBatch(split!.entry!.id)
  expect((await db.effects.get(link.entityId))?.deleted_at).toBeNull()
  expect((await db.effects.where('source_id').equals(split!.id).first())?.deleted_at).toBeTruthy()
})

it('logs once at the full daily goal and leaves independent entries on correction', async () => {
  await logActivity(activity, { add: 5 }, { today })
  expect(await total(habit)).toBe(0)
  await changeAmount(habit, { add: 1 }, { today })
  expect(await total(activity)).toBe(5)
  await changeAmount(habit, { add: 1 }, { today })
  await changeAmount(habit, { add: 1 }, { today })
  expect(await total(activity)).toBe(8)
  await changeAmount(habit, { exact: 1 }, { today })
  expect(await total(activity)).toBe(5)
})

it('completes the remaining amount without echoing the log and undoes the batch', async () => {
  await changeAmount(habit, { add: 1 }, { today })
  await link(true)
  const log = await logActivity(activity, { add: 4 }, { today })
  expect(await total(activity)).toBe(4)
  expect(await total(habit)).toBe(2)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.completed_at).toBeTruthy()
  await undoBatch(log!.entry.id)
  expect(await total(habit)).toBe(1)
  expect(await total(activity)).toBe(0)
})

it.each([false, true])('keeps both direct logs but fills one day once (undo second: %s)', async (undoSecond) => {
  await updateTask(habit, { habit_amount: 3 })
  await changeAmount(habit, { add: 1 }, { today })
  await link(true)
  const original = db.name
  const base = await db.outbox.toArray()
  const first = await logActivity(activity, { add: 4 }, { today })
  const left = await db.outbox.toArray()
  useDatabase(`other-log-${n++}`)
  resetDeviceId()
  await getDeviceId()
  await applyOps(base)
  const second = await logActivity(activity, { add: 5 }, { today })
  const right = await db.outbox.toArray()
  if (!undoSecond) {
    useDatabase(original)
    resetDeviceId()
  }
  const remote = undoSecond ? left : right
  for (let pass = 0; pass < 2; pass++) {
    await applyOps(remote)
    expect(await total(activity)).toBe(9)
    expect(await total(habit)).toBe(3)
  }
  await undoBatch((undoSecond ? second : first)!.entry.id)
  expect(await total(activity)).toBe(undoSecond ? 4 : 5)
  expect(await total(habit)).toBe(3)
  expect(await db.tasks.get(occurrenceId(habit, today))).toMatchObject({ deleted_at: null, completed_at: expect.any(Number) })
})

it('keeps manual increments made before and after a direct log when undoing it', async () => {
  await updateTask(habit, { habit_amount: 3 })
  await link(true)
  await changeAmount(habit, { add: 1 }, { today })
  const log = await logActivity(activity, { add: 4 }, { today })
  await changeAmount(habit, { add: 1 }, { today })
  expect(await total(habit)).toBe(4)
  await undoBatch(log!.entry.id)
  expect(await total(habit)).toBe(2)
  expect(await total(activity)).toBe(0)
})

it('does not treat a positive Set total adjustment as support for a direct fill', async () => {
  await link(true)
  const log = await logActivity(activity, { add: 4 }, { today })
  await logActivity(activity, { exact: 7 }, { today })
  await undoBatch(log!.entry.id)
  expect(await total(activity)).toBe(3)
  expect(await total(habit)).toBe(0)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeTruthy()
})

it.each([false, true])('removes the fill with the last consecutive addition (undo second first: %s)', async (secondFirst) => {
  await link(true)
  const first = await logActivity(activity, { add: 4 }, { today })
  const second = await logActivity(activity, { add: 5 }, { today })
  await undoBatch((secondFirst ? second : first)!.entry.id)
  expect(await total(activity)).toBe(secondFirst ? 4 : 5)
  expect(await total(habit)).toBe(2)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeNull()
  await undoBatch((secondFirst ? first : second)!.entry.id)
  expect(await total(activity)).toBe(0)
  expect(await total(habit)).toBe(0)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeTruthy()
  expect((await db.tasks.get(habit))?.due?.date).toBe(today)
})

it.each([1, 2])('reverses a subtraction from the fill without undoing its %i servings', async (servings) => {
  await link(true)
  for (let i = 0; i < servings; i++) await logActivity(activity, { add: 4 }, { today })
  const correction = await changeAmount(habit, { add: -1 }, { today })
  expect(await total(habit)).toBe(1)
  await undoBatch(correction!.entry.id)
  expect(await total(habit)).toBe(2)
  expect(await db.tasks.get(occurrenceId(habit, today))).toMatchObject({ deleted_at: null, completed_at: expect.any(Number) })
  expect(await total(activity)).toBe(4 * servings)
})

it('undoes an untouched activity log without overwriting a subtraction', async () => {
  await link(true)
  await updateTask(habit, { habit_amount: 3 })
  await changeAmount(habit, { add: 1 }, { today })
  const log = await logActivity(activity, { add: 4 }, { today })
  await changeAmount(habit, { add: -2 }, { today })
  const result = await undoBatch(log!.entry.id)
  expect(result.skipped).toContain('Lift')
  expect(await total(activity)).toBe(0)
  expect(await total(habit)).toBe(1)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeTruthy()
})

it('retains the other offline addition when Undo happens before sync', async () => {
  await link(true)
  const original = db.name
  const base = await db.outbox.toArray()
  const survivor = await logActivity(activity, { add: 4 }, { today })
  const first = await db.outbox.toArray()
  useDatabase(`undo-before-sync-${n++}`)
  resetDeviceId()
  await getDeviceId()
  await applyOps(base)
  const log = await logActivity(activity, { add: 5 }, { today })
  await undoBatch(log!.entry.id)
  const second = await db.outbox.toArray()
  for (const ops of [first, second]) {
    if (ops === second) { useDatabase(original); resetDeviceId() }
    await applyOps(ops)
    await applyOps(ops)
    expect(await total(activity)).toBe(4)
    expect(await total(habit)).toBe(2)
    expect(await db.tasks.get(occurrenceId(habit, today))).toMatchObject({ deleted_at: null, completed_at: expect.any(Number) })
    expect((await db.tasks.get(habit))?.due?.date).toBe('2026-10-13')
  }
  await undoBatch(survivor!.entry.id)
  expect(await total(activity)).toBe(0)
  expect(await total(habit)).toBe(0)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeTruthy()
  expect((await db.tasks.get(habit))?.due?.date).toBe(today)
})

it('withdraws a later contribution on a device that never wrote the completion', async () => {
  await link(true)
  const original = db.name
  const first = await logActivity(activity, { add: 4 }, { today })
  const left = await db.outbox.toArray()
  useDatabase(`later-support-${n++}`)
  const other = db.name
  resetDeviceId()
  await getDeviceId()
  await applyOps(left)
  const second = await logActivity(activity, { add: 5 }, { today })
  const right = await db.outbox.toArray()
  useDatabase(original)
  resetDeviceId()
  await applyOps(right)
  await undoBatch(first!.entry.id)
  const withdrawn = await db.outbox.toArray()
  useDatabase(other)
  resetDeviceId()
  await applyOps(withdrawn)
  expect(await total(habit)).toBe(2)
  await undoBatch(second!.entry.id)
  expect(await total(habit)).toBe(0)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeTruthy()
  expect((await db.tasks.get(habit))?.due?.date).toBe(today)
})

it.each(['backfill', 'overdue', 'rescheduled', 'edited deadline'])('replays only the original series advance after an offline Undo: %s', async (state) => {
  await link(true)
  const due = { date: '2026-10-08' }
  await updateTask(habit, { due: { date: '2026-10-07' } })
  await changeAmount(habit, { add: 2 }, { today: '2026-10-07' })
  expect((await db.tasks.get(habit))?.due).toEqual(due)
  const date = state === 'backfill' ? '2026-10-11' : today
  const base = await db.outbox.toArray()
  await logActivity(activity, { add: 4 }, { date, today })
  expect((await db.tasks.get(occurrenceId(habit, date)))?.completed_at).toBeTruthy()
  const left = await db.outbox.toArray()
  useDatabase(`replayed-advance-${n++}`)
  resetDeviceId()
  await getDeviceId()
  await applyOps(base)
  const second = await logActivity(activity, { add: 5 }, { date, today })
  await undoBatch(second!.entry.id)
  const moved = { date: '2026-10-09' }
  if (state === 'rescheduled') await updateTask(habit, { due: moved })
  if (state === 'edited deadline') await updateTask(habit, { deadline: '2026-10-20' })
  await applyOps(left)
  expect(await db.tasks.get(occurrenceId(habit, date))).toMatchObject({ completed_at: expect.any(Number), deleted_at: null })
  const series = await db.tasks.get(habit)
  expect(series?.due).toEqual(state === 'backfill' ? due : state === 'rescheduled' ? moved : { date: '2026-10-13' })
  if (state === 'edited deadline') expect(series?.deadline).toBe('2026-10-20')
})

it('does not echo backdated offline fills on an unscheduled day', async () => {
  await link(true)
  await updateTask(habit, { recurrence: 'every mon', due: { date: '2026-10-19' } })
  const original = db.name
  const base = await db.outbox.toArray()
  const opts = { date: '2026-10-11', today }
  await logActivity(activity, { add: 4 }, opts)
  const left = await db.outbox.toArray()
  useDatabase(`off-schedule-${n++}`)
  resetDeviceId()
  await getDeviceId()
  await applyOps(base)
  await logActivity(activity, { add: 5 }, opts)
  const right = await db.outbox.toArray()
  for (const ops of [left, right]) {
    if (ops === right) { useDatabase(original); resetDeviceId() }
    await applyOps(ops)
    await applyOps(ops)
    const tallies = await db.habitTallies.toArray()
    expect(dayTotals(habit, tallies).get(opts.date)).toBe(2)
    expect(dayTotals(activity, tallies).get(opts.date)).toBe(9)
    expect(await db.tasks.get(occurrenceId(habit, opts.date))).toBeUndefined()
  }
})

it.each(['edited deadline', 'prior deadline', 'moved', 'overdue'])('restores the original habit after the winning device undoes first: %s', async (state) => {
  await link(true)
  const dates = { due: { date: '2026-10-08' }, start: '2026-10-07', deadline: '2026-10-10' }
  const moved = { date: '2026-10-15' }
  if (state === 'overdue') await updateTask(habit, dates)
  if (state === 'moved') await actOnOccurrence(habit, today, { kind: 'move', due: moved }, { today })
  const original = db.name
  const base = await db.outbox.toArray()
  const first = await logActivity(activity, { add: 4 }, { today })
  const left = await db.outbox.toArray()
  const day = occurrenceId(habit, today)
  useDatabase(`owner-first-${n++}`)
  resetDeviceId()
  const owner = await getDeviceId()
  await applyOps(base)
  if (state === 'prior deadline') await updateTask(habit, { deadline: '2026-10-20' })
  const second = await logActivity(activity, { add: 5 }, { today })
  await applyOps(left)
  expect((await db.tasks.get(day))?._clock.completed_at.device).toBe(owner)
  await undoBatch(second!.entry.id)
  if (state === 'edited deadline') await updateTask(habit, { deadline: '2026-10-20' })
  await changeAmount(habit, { add: 1 }, { today })
  const right = await db.outbox.toArray()
  useDatabase(original)
  resetDeviceId()
  await applyOps(right)
  expect(await total(activity)).toBe(4)
  expect(await total(habit)).toBe(3)
  expect(await db.tasks.get(day)).toMatchObject({ deleted_at: null, completed_at: expect.any(Number), _clock: { completed_at: { device: owner } } })
  await undoBatch(first!.entry.id)
  expect(await total(activity)).toBe(0)
  expect(await total(habit)).toBe(1)
  if (state === 'moved') {
    expect(await db.tasks.get(day)).toMatchObject({ due: moved, completed_at: null, deleted_at: null, skipped: false })
  } else {
    expect((await db.tasks.get(day))?.deleted_at).toBeTruthy()
    expect(await db.tasks.get(habit)).toMatchObject(state === 'overdue' ? dates : { due: { date: today }, deadline: '2026-10-20' })
  }
})

it('leaves the advance in place when an independent check-in supersedes the activity completion', async () => {
  await link(true)
  const log = await logActivity(activity, { add: 4 }, { today })
  const day = occurrenceId(habit, today)
  const later = Date.now() + 60000
  await updateTask(day, { completed_at: later })
  await undoBatch(log!.entry.id)
  expect(await total(activity)).toBe(0)
  expect(await db.tasks.get(day)).toMatchObject({ completed_at: later, deleted_at: null })
  expect((await db.tasks.get(habit))?.due?.date).toBe('2026-10-13')
})

it.each(['original', 'no history', 'redo'])('withdraws the last support after both devices undo independently: %s', async (state) => {
  await link(true)
  const original = db.name
  const base = await db.outbox.toArray()
  const first = await logActivity(activity, { add: 4 }, { today })
  const left = await db.outbox.toArray()
  useDatabase(`two-undos-${n++}`)
  resetDeviceId()
  await getDeviceId()
  await applyOps(base)
  const dates = { due: { date: '2026-10-08', time: '10:00', tz: 'Europe/Rome' }, start: '2026-10-07', deadline: '2026-10-10' }
  if (state !== 'original') await updateTask(habit, dates)
  const second = await logActivity(activity, { add: 5 }, { today })
  if (state === 'redo') {
    await undoBatch(second!.entry.id)
    await redoBatch(second!.entry.id)
  }
  const right = await db.outbox.toArray()
  await applyOps(left)
  await undoBatch(second!.entry.id)
  const undone = await db.outbox.toArray()
  useDatabase(original)
  resetDeviceId()
  await applyOps(right)
  await undoBatch(first!.entry.id)
  expect(await total(habit)).toBe(2)
  if (state !== 'original') await db.assistantUndo.clear()
  await applyOps(undone)
  await applyOps(undone)
  expect(await total(activity)).toBe(0)
  expect(await total(habit)).toBe(0)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeTruthy()
  expect(await db.tasks.get(habit)).toMatchObject(state === 'original' ? { due: { date: today } } : dates)
})

it('applies a reviewed assistant check-in without adding a second serving', async () => {
  await link(true)
  await applyChanges([
    { entity: 'habit_tally', entityId: 'logged', create: true, patch: { series_id: activity, date: today, device: 'assistant', count: 4 } },
    { entity: 'task', entityId: occurrenceId(habit, today), create: true, patch: { series_id: habit, occurrence_date: today, completed_at: Date.now() } },
  ])
  expect(await total(activity)).toBe(4)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.completed_at).toBeTruthy()
})

it.each([false, true])('keeps the winning habit serving when the other device undoes (final day: %s)', async (final) => {
  if (final) await updateTask(habit, { recurrence: `every day until ${today}` })
  const id = final ? habit : occurrenceId(habit, today)
  const original = db.name
  const base = await db.outbox.toArray()
  const result = await changeAmount(habit, { add: 2 }, { today })
  useDatabase(`winning-links-${n++}`)
  resetDeviceId()
  await getDeviceId()
  await applyOps(base)
  await changeAmount(habit, { add: 2 }, { today })
  const winner = await db.outbox.toArray()
  useDatabase(original)
  resetDeviceId()
  await applyOps(winner)
  await undoBatch(result!.entry.id)
  expect((await db.tasks.get(id))?.completed_at).toBeTruthy()
  expect(await total(habit)).toBe(2)
  expect(await total(activity)).toBe(3)
})

it.each([false, true])('restores a split day with one remaining full tally (reverse check-in: %s)', async (reverse) => {
  await link(reverse)
  const other = Object.entries({ series_id: habit, date: today, device: 'other', count: 1 }).map(([field, value]) => ({
    entity: 'habit_tally' as const, entityId: 'remote', field, value, device: 'other', id: field, ts: Date.now(),
  }))
  await applyOps(other)
  if (reverse) await logActivity(activity, { add: 5 }, { today })
  else await changeAmount(habit, { add: 1 }, { today })
  expect(await total(activity)).toBe(reverse ? 5 : 3)
  await changeAmount(habit, { add: -1 }, { today })
  expect(await total(activity)).toBe(reverse ? 5 : 0)
  const later = await createActivity({ title: 'Walk', serving: 1, unit: 'km' })
  await mutateMany(activityLinks.activityEdits(habit, [{ id: later, reverse: false }]))
  const increment = { ...other[3], id: 'increment', value: 2, ts: other[3].ts + 1 }
  await applyOps([increment])
  await applyOps([increment])
  expect(await total(habit)).toBe(2)
  expect(await db.tasks.get(occurrenceId(habit, today))).toMatchObject({ completed_at: expect.any(Number), deleted_at: null })
  expect(await total(activity)).toBe(reverse ? 5 : 3)
  expect(await total(later)).toBe(0)
})

it('retracts a serving after unlinking a habit without changing manual logs', async () => {
  await logActivity(activity, { add: 5 }, { today })
  await changeAmount(habit, { add: 2 }, { today })
  expect(await total(activity)).toBe(8)
  await mutateMany([{ entity: 'effect', entityId: 'link', patch: { deleted_at: Date.now() } }])
  await changeAmount(habit, { exact: 1 }, { today })
  expect(await total(activity)).toBe(5)
})

it.each(['personal', 'shared'])('merges offline habit progress in a %s project', async (scope) => {
  const projectId = await createProject({ name: 'Fitness' })
  await updateTask(habit, { project_id: projectId })
  if (scope === 'shared') await db.memberships.put({ projectId, role: 'owner', ownerId: 'me', members: [] })
  await changeAmount(habit, { add: 1 }, { today })
  const ops = Object.entries({ series_id: habit, date: today, device: 'other', count: 1 }).map(([field, value]) => ({
    entity: 'habit_tally' as const, entityId: 'remote', field, value, device: 'other', id: field, ts: Date.now(),
  }))
  await applyOps(ops)
  await applyOps(ops)
  expect(await total(habit)).toBe(2)
  const day = await db.tasks.get(occurrenceId(habit, today))
  if (scope === 'shared') {
    expect(day).toBeUndefined()
    expect(await total(activity)).toBe(0)
  } else {
    expect(day?.completed_at).toBeTruthy()
    expect(await total(activity)).toBe(3)
  }
})

it.each(['count', 'deleted_at'])('reconciles a split goal on replay and after correcting %s', async (field) => {
  await logActivity(activity, { add: 5 }, { today })
  await changeAmount(habit, { add: 1 }, { today })
  const ops = Object.entries({ series_id: habit, date: today, device: 'other', count: 1 }).map(([field, value]) => ({
    entity: 'habit_tally' as const, entityId: 'remote', field, value, device: 'other', id: field, ts: Date.now(),
  }))
  await applyOps(ops)
  await applyOps(ops)
  expect(await total(activity)).toBe(8)
  const correction = { ...ops[3], id: 'correction', field, value: field === 'count' ? 0 : Date.now(), ts: ops[3].ts + 1 }
  await applyOps([correction])
  await applyOps(ops)
  expect(await total(habit)).toBe(1)
  expect(await total(activity)).toBe(5)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeTruthy()
})

function remoteCount(count: number) {
  return Object.entries({ series_id: habit, date: today, device: 'other', count }).map(([field, value]) => ({
    entity: 'habit_tally' as const, entityId: 'remote', field, value, device: 'other', id: field, ts: Date.now(),
  }))
}

it('reconciles the split day while undoing and redoing a priority edit', async () => {
  const priority = (await db.tasks.get(habit))!.priority
  const entry = await applyChanges([
    { entity: 'task', entityId: habit, patch: { priority: 1 } },
    { entity: 'habit_tally', entityId: 'local', create: true, patch: { series_id: habit, date: today, device: 'local', count: 1 } },
  ])
  await applyOps(remoteCount(1))
  expect(await total(activity)).toBe(3)
  await undoBatch(entry!.id)
  expect((await db.tasks.get(habit))?.priority).toBe(priority)
  expect(await total(activity)).toBe(0)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeTruthy()
  await redoBatch(entry!.id)
  expect((await db.tasks.get(habit))?.priority).toBe(1)
  expect(await total(activity)).toBe(3)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeNull()
})

it.each([false, true])('keeps a day another device still fills through Undo and Redo (final: %s)', async (final) => {
  if (final) await updateTask(habit, { recurrence: `every day until ${today}` })
  const result = await changeAmount(habit, { add: 2 }, { today })
  await applyOps(remoteCount(2))
  const id = final ? habit : occurrenceId(habit, today)
  const before = await db.tasks.get(id)
  const due = (await db.tasks.get(habit))?.due
  for (const action of [undoBatch, redoBatch]) {
    await action(result!.entry.id)
    expect(await total(habit)).toBe(action === undoBatch ? 2 : 4)
    expect(await total(activity)).toBe(3)
    expect((await db.tasks.get(habit))?.due).toEqual(due)
    expect(await db.tasks.get(id)).toMatchObject({ completed_at: before!.completed_at, deleted_at: null })
  }
})

it('does not revive a day when undoing a correction after the other device withdrew its share', async () => {
  const remote = remoteCount(1)
  await applyOps(remote)
  await changeAmount(habit, { add: 1 }, { today })
  const result = await changeAmount(habit, { add: -1 }, { today })
  await applyOps([{ ...remote[3], id: 'withdraw', value: 0, ts: remote[3].ts + 1 }])
  for (const action of [undoBatch, redoBatch]) {
    await action(result!.entry.id)
    expect(await total(habit)).toBe(action === undoBatch ? 1 : 0)
    expect(await total(activity)).toBe(0)
    expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeTruthy()
  }
})

it('rechecks progress on Redo when a device withdraws its share after Undo', async () => {
  const remote = remoteCount(1)
  await applyOps(remote)
  const result = await changeAmount(habit, { add: 1 }, { today })
  expect(await total(activity)).toBe(3)
  await undoBatch(result!.entry.id)
  await applyOps([{ ...remote[3], id: 'withdraw', value: 0, ts: remote[3].ts + 1 }])
  await redoBatch(result!.entry.id)
  expect(await total(habit)).toBe(1)
  expect(await total(activity)).toBe(0)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeTruthy()
  expect((await db.tasks.get(habit))?.due?.date).toBe(today)
})

it.each(['undo', 'sync'])('reopens a split day after moving its serving and correcting progress via %s', async (path) => {
  const first = await changeAmount(habit, { add: 1 }, { today })
  const ops = remoteCount(1)
  await applyOps(ops)
  const original = await db.habitTallies.where('series_id').equals(activity).first()
  const date = '2026-10-11'
  await editActivityLog(original!, { date, amount: 3, note: '' }, today)
  const moved = async () => dayTotals(activity, await db.habitTallies.toArray()).get(date) ?? 0
  expect(await moved()).toBe(3)
  if (path === 'undo') await undoBatch(first!.entry!.id)
  else await applyOps([{ ...ops[3], id: 'correction', value: 0, ts: ops[3].ts + 1 }])
  expect(await total(habit)).toBe(1)
  expect(await moved()).toBe(0)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeTruthy()
})

it.each(['amount', 'timed', 'unlinked'])('reconciles a split %s day in the same Undo and Redo', async (kind) => {
  const timed = kind === 'timed'
  if (timed) await updateTask(habit, { habit_amount: 0, habit_times: ['08:00', '20:00'] })
  await logActivity(activity, { add: 5 }, { today })
  const original = db.name
  const base = await db.outbox.toArray()
  const first = timed ? await checkInInstance(habit, '08:00', false, { today }) : await changeAmount(habit, { add: 1 }, { today })
  if (!first?.entry) throw new Error('Missing Undo entry for the first contribution')
  const left = await db.outbox.toArray()
  const second = `split-links-${n++}`
  useDatabase(second)
  resetDeviceId()
  await getDeviceId()
  await applyOps(base)
  if (timed) await checkInInstance(habit, '20:00', false, { today })
  else await changeAmount(habit, { add: 1 }, { today })
  const right = await db.outbox.toArray()
  await applyOps(left)
  expect(await total(activity)).toBe(8)
  useDatabase(original)
  resetDeviceId()
  await applyOps(right)
  expect(await total(activity)).toBe(8)
  if (kind === 'unlinked') await mutateMany([{ entity: 'effect', entityId: 'link', patch: { deleted_at: Date.now() } }])
  const history = await db.assistantUndo.count()
  await undoBatch(first.entry.id)
  expect(await db.assistantUndo.count()).toBe(history)
  expect(await total(activity)).toBe(5)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeTruthy()
  const undone = await db.outbox.toArray()
  await redoBatch(first.entry.id)
  expect(await total(activity)).toBe(kind === 'unlinked' ? 5 : 8)
  const redone = await db.outbox.toArray()
  useDatabase(second)
  resetDeviceId()
  await applyOps(undone)
  expect(await total(activity)).toBe(5)
  await applyOps(redone)
  expect(await total(activity)).toBe(kind === 'unlinked' ? 5 : 8)
})

it.each([true, false])('retracts a corrected final day after sync (unlinked: %s)', async (unlink) => {
  await updateTask(habit, { recurrence: `every day until ${today}` })
  await logActivity(activity, { add: 5 }, { today })
  const other = Object.entries({ series_id: habit, date: today, device: 'other', count: 1 }).map(([field, value]) => ({
    entity: 'habit_tally' as const, entityId: 'remote', field, value, device: 'other', id: field, ts: Date.now(),
  }))
  await applyOps(other)
  await changeAmount(habit, { add: 1 }, { today })
  expect((await db.tasks.get(habit))?.completed_at).toBeTruthy()
  expect(await total(activity)).toBe(8)
  if (unlink) await mutateMany([{ entity: 'effect', entityId: 'link', patch: { deleted_at: Date.now() } }])
  await applyOps([{ ...other[3], id: 'correction', value: 0, ts: other[3].ts + 1 }])
  expect(await total(activity)).toBe(5)
  expect((await db.tasks.get(habit))?.completed_at).toBeNull()
})

it('keeps a correction queued as sync finishes planning a split goal', async () => {
  await changeAmount(habit, { add: 1 }, { today })
  const ops = Object.entries({ series_id: habit, date: today, device: 'other', count: 1 }).map(([field, value]) => ({
    entity: 'habit_tally' as const, entityId: 'remote', field, value, device: 'other', id: field, ts: Date.now(),
  }))
  await applyOps(ops, { hasMore: true })
  const plan = activityLinks.mergedHabitDays
  let correction: ReturnType<typeof changeAmount> | undefined
  const spy = vi.spyOn(activityLinks, 'mergedHabitDays').mockImplementationOnce(async (touched) => {
    const changes = await plan(touched)
    correction = changeAmount(habit, { add: -1 }, { today })
    return changes
  })
  try {
    await applyOps([], { hasMore: false })
    await correction
  } finally {
    spy.mockRestore()
  }
  expect(await total(habit)).toBe(1)
  expect(await total(activity)).toBe(0)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeTruthy()
})

it('does not clear a separate check-in when a partial tally is withdrawn', async () => {
  await changeAmount(habit, { add: 1 }, { today })
  await mutateMany([{ entity: 'task', entityId: occurrenceId(habit, today),
    patch: { series_id: habit, occurrence_date: today, completed_at: Date.now() } }])
  await updateTask(occurrenceId(habit, today), { completed_at: Date.now(), description: 'My note' })
  await applyOps(Object.entries({ series_id: habit, date: today, device: 'other', count: 0 }).map(([field, value]) => ({
    entity: 'habit_tally' as const, entityId: 'remote', field, value, device: 'other', id: field, ts: Date.now(),
  })))
  expect((await db.tasks.get(occurrenceId(habit, today)))?.deleted_at).toBeFalsy()
  expect(await total(activity)).toBe(3)
})

it('does not publish a check-in from an incomplete pull', async () => {
  await changeAmount(habit, { add: 1 }, { today })
  const ops = Object.entries({ series_id: habit, date: today, device: 'other', count: 1 }).map(([field, value]) => ({
    entity: 'habit_tally' as const, entityId: 'remote', field, value, device: 'other', id: field, ts: Date.now(),
  }))
  await applyOps(ops, { hasMore: true })
  expect(await total(habit)).toBe(2)
  expect(await total(activity)).toBe(0)
  await applyOps([], { hasMore: false })
  expect(await total(activity)).toBe(3)
})

it('withdraws a split instance day without deleting the remaining check-in', async () => {
  await updateTask(habit, { habit_amount: 0, habit_times: ['08:00', '20:00'] })
  await checkInInstance(habit, '08:00', false, { today })
  const ops = Object.entries({ series_id: habit, date: today, time: '20:00', outcome: 'done' }).map(([field, value]) => ({
    entity: 'habit_instance' as const, entityId: instanceId(habit, today, '20:00'), field, value, device: 'other', id: field, ts: Date.now(),
  }))
  await applyOps(ops)
  expect(await total(activity)).toBe(3)
  await applyOps([{ ...ops[3], id: 'correction', field: 'deleted_at', value: Date.now(), ts: ops[3].ts + 1 }])
  expect(await total(activity)).toBe(0)
  expect((await db.habitInstances.get(instanceId(habit, today, '08:00')))?.outcome).toBe('done')
})

it('counts only the last required instance and can fill both times from one log', async () => {
  await updateTask(habit, { habit_amount: 0, habit_times: ['08:00', '20:00'] })
  await checkInInstance(habit, '08:00', false, { today })
  expect(await total(activity)).toBe(0)
  const last = await checkInInstance(habit, '20:00', false, { today })
  expect(await total(activity)).toBe(3)
  await undoBatch(last!.entry!.id)
  expect(await total(activity)).toBe(0)
  await link(true)
  await logActivity(activity, undefined, { today })
  expect((await db.habitInstances.toArray()).filter((r) => !r.deleted_at && r.outcome === 'done')).toHaveLength(2)
  expect(await total(activity)).toBe(3)
})
