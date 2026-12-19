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
