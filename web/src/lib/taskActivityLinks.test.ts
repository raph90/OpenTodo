import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { dayTotals } from './activities'
import { createActivity, editActivityLog, logActivity } from './activityActions'
import { activityEdits, linkedChanges } from './activityLinks'
import { linkInputs, previewLink, saveLink } from './activityLinkActions'
import { effectiveTallies } from './linkedActivities'
import { applyChanges, refreshReview, reviewChangeSet } from './assistant'
import { db, useDatabase } from './db'
import { changeAmount, checkIn } from './habitActions'
import { checkInInstance, moveInstance } from './habitInstanceActions'
import { occurrenceId } from './ids'
import { applyOps, completeTask, CreateConflictError, createTask, getDeviceId, mutateMany, resetDeviceId, updateTask } from './ops'
import { applyBatch, redoBatch, undoBatch } from './undo'
import { completeUndoable } from './undoActions'

const today = '2026-10-12'
const now = new Date(2026, 9, 12, 14).getTime()
let n = 0
let activity: string, task: string, habit: string
const total = async (id: string) => dayTotals(id, await db.habitTallies.toArray()).get(today) ?? 0
const attach = (id: string) => mutateMany([{ entity: 'effect', entityId: `link-${id}`, patch: {
  source_kind: 'task', source_id: id, target_kind: 'activity', target_id: activity, created_at: 1,
} }])
beforeEach(async () => {
  useDatabase(`task-links-${n++}`)
  resetDeviceId()
  await getDeviceId()
  activity = await createActivity({ title: 'Walk', serving: 3, unit: 'km' })
  task = await createTask({ title: 'Walk the dog' })
  habit = await createTask({ title: 'Move', recurrence: 'every day', due: { date: today } })
  await updateTask(habit, { habit: true, habit_amount: 3 })
  await attach(task)
})

it.each([[2, 5], [5, 2]])('reviews a tally replacement from %i to %i', async (before, after) => {
  await logActivity(activity, { add: before }, { today })
  const [row] = await db.habitTallies.toArray()
  const review = await reviewChangeSet([{ entity: 'habit_tally', entityId: row.id, patch: { count: after } }])
  expect(review.items[0].title).toContain(`${before} km → ${after} km`)
})

it.each(['task', 'habit'])('keeps a cleared %s serving removed when a previous offline move arrives', async (kind) => {
  const target = await createActivity({ title: 'Outdoors', serving: 1, unit: 'walks' })
  await saveLink((await previewLink({ source: activity, target, amount: 1 }))!, {})
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: false }]))
  const complete = (done: boolean) => kind === 'task' ? completeUndoable(task, done, { today, now })
    : changeAmount(habit, { exact: done ? 3 : 0 }, { today, now })
  await complete(true)
  const original = (await db.habitTallies.where('series_id').equals(activity).first())!
  await complete(false)
  await db.habitTallies.put({ ...original, id: 'late', date: '2026-10-11', log_origin: original.id, log_revision: 1 })
  const { tasks, effects, tallies } = await linkInputs(activity, target)
  expect(effectiveTallies(tasks, effects, tallies)).toHaveLength(0)
})

it.each(['task', 'habit'])('reactivates a moved %s serving on the original day', async (kind) => {
  const target = await createActivity({ title: 'Outdoors', serving: 1, unit: 'walks' })
  await saveLink((await previewLink({ source: activity, target, amount: 1 }))!, {})
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: false }]))
  const complete = (done: boolean) => kind === 'task' ? completeUndoable(task, done, { today, now })
    : changeAmount(habit, { exact: done ? 3 : 0 }, { today, now })
  await complete(true)
  const original = await db.habitTallies.where('series_id').equals(activity).first()
  await editActivityLog(original!, { date: '2026-10-11', amount: 4, note: '' }, today)
  await complete(false)
  await complete(true)
  const { tasks, effects, tallies } = await linkInputs(activity, target)
  const rows = effectiveTallies(tasks, effects, tallies)
  expect(dayTotals(activity, rows)).toEqual(new Map([[today, 3]]))
  expect(dayTotals(target, rows)).toEqual(new Map([[today, 1]]))
})

it.each(['task', 'habit'])('retracts a moved %s serving without disturbing manual logs', async (kind) => {
  const yesterday = '2026-10-11'
  await logActivity(activity, { add: 5 }, { today, date: yesterday })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: false }]))
  if (kind === 'task') await completeUndoable(task, true, { today, now })
  else await changeAmount(habit, { add: 3 }, { today, now })
  const original = (await db.habitTallies.where('series_id').equals(activity).toArray()).find((t) => t.date === today)!
  const move = await editActivityLog(original, { date: yesterday, amount: 4, note: 'Moved' }, today)
  const movedTotal = async () => dayTotals(activity, await db.habitTallies.toArray()).get(yesterday)
  expect(await movedTotal()).toBe(9)
  const correction = kind === 'task' ? await completeUndoable(task, false, { today, now })
    : await changeAmount(habit, { exact: 0 }, { today, now })
  expect(await movedTotal()).toBe(5)
  await undoBatch(correction!.entry!.id)
  expect(await movedTotal()).toBe(9)
  await undoBatch(move!.entry.id)
  expect(await movedTotal()).toBe(5)
  expect(await total(activity)).toBe(3)
})

it.each(['task', 'habit'])('undoes the original %s completion after two log moves', async (kind) => {
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: false }]))
  const completion = kind === 'task' ? await completeUndoable(task, true, { today, now })
    : await changeAmount(habit, { add: 3 }, { today, now })
  for (const date of ['2026-10-11', '2026-10-10']) {
    const live = await db.habitTallies.where('series_id').equals(activity).filter((row) => !row.deleted_at).first()
    await editActivityLog(live!, { date, amount: 3, note: '' }, today)
  }
  const totals = async () => dayTotals(activity, await db.habitTallies.toArray())
  await undoBatch(completion!.entry!.id)
  expect(await totals()).toEqual(new Map())
  await redoBatch(completion!.entry!.id)
  expect(await totals()).toEqual(new Map([['2026-10-10', 3]]))
  await undoBatch(completion!.entry!.id)
  expect(await totals()).toEqual(new Map())
})

it('leaves a manual check-in made after preview untouched on Apply and Undo', async () => {
  await updateTask(habit, { habit_amount: 0 })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const proposal = await linkedChanges([{ entity: 'task', entityId: task, patch: { completed_at: now } }])
  const review = await reviewChangeSet(proposal)
  const id = occurrenceId(habit, today)
  expect(review.items.find((i) => i.change.entityId === id)).toMatchObject({ state: 'ok', checked: true })
  await checkIn(habit, true, { today, now: now + 1000 })
  const fresh = await refreshReview(review)
  expect.soft(fresh.items.find((i) => i.change.entityId === id)).toMatchObject({ state: 'stale', checked: false })
  const batch = await applyChanges(fresh.items.filter((i) => i.checked).map((i) => i.change))
  await undoBatch(batch!.id)
  expect(await db.tasks.get(id)).toMatchObject({ deleted_at: null, completed_at: now + 1000, tiny: true })
})

it('unchecks a server revival when a synced write restores the serving first', async () => {
  const proposal = await linkedChanges([{ entity: 'task', entityId: task, patch: { completed_at: now } }])
  const serving = proposal.find((c) => c.entity === 'habit_tally')!
  const batch = await applyChanges(proposal)
  await undoBatch(batch!.id)
  const review = await reviewChangeSet([serving])
  expect(review.items[0]).toMatchObject({ state: 'ok', checked: true })
  const row = await db.habitTallies.get(serving.entityId)
  await applyOps([{ id: crypto.randomUUID(), entity: 'habit_tally', entityId: serving.entityId,
    field: 'deleted_at', value: null, ts: row!._clock.deleted_at.ts + 1, device: 'phone' }])
  expect((await refreshReview(review)).items[0]).toMatchObject({ state: 'stale', checked: false })
})

it('rejects the entire batch if a linked creation collides after the last refresh', async () => {
  await updateTask(habit, { habit_amount: 0 })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const proposal = await linkedChanges([{ entity: 'task', entityId: task, patch: { completed_at: now } }])
  const fresh = await refreshReview(await reviewChangeSet(proposal))
  await checkIn(habit, true, { today, now: now + 1000 })
  const outbox = await db.outbox.count()
  const history = await db.assistantUndo.count()
  await expect(applyChanges(fresh.items.map((i) => i.change))).rejects.toBeInstanceOf(CreateConflictError)
  expect(await db.outbox.count()).toBe(outbox)
  expect(await db.assistantUndo.count()).toBe(history)
  expect((await db.tasks.get(task))?.completed_at).toBeFalsy()
  expect((await db.tasks.get(occurrenceId(habit, today)))?.tiny).toBe(true)
})

it('applies only the reviewed server serving even if the link has changed', async () => {
  const proposal = await linkedChanges([{ entity: 'task', entityId: task, patch: { completed_at: now } }])
  const replacement = await createActivity({ title: 'Run', serving: 1, unit: 'km' })
  await mutateMany([{ entity: 'effect', entityId: `link-${task}`, patch: { target_id: replacement } }])
  await applyChanges(proposal)
  expect(await total(activity)).toBe(3)
  expect(await total(replacement)).toBe(0)
})

it.each([false, true])('records one serving and respects reverse opt-in %s through Undo', async (reverse) => {
  await logActivity(activity, { add: 2 }, { today })
  expect((await db.tasks.get(task))?.completed_at).toBeFalsy()
  await changeAmount(habit, { add: 1 }, { today })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse }]))
  const result = await completeUndoable(task, true, { today, now })
  expect(await total(activity)).toBe(5)
  expect(await total(habit)).toBe(reverse ? 3 : 1)
  await undoBatch(result.entry!.id)
  expect(await total(habit)).toBe(1)
  expect(await total(activity)).toBe(2)
})

it.each(['direct', 'undoable'])('keeps an increment queued behind a %s linked completion', async (mode) => {
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const changes = [{ entity: 'task' as const, entityId: task, patch: { completed_at: now } }]
  await Promise.all([
    mode === 'direct' ? mutateMany(changes) : applyBatch(changes, { source: 'action' }),
    changeAmount(habit, { add: 1 }, { today }),
  ])
  expect(await total(habit)).toBe(4)
  expect(await total(activity)).toBe(3)
})

it('finishes a pending increment before a recurring completion fills the goal', async () => {
  await updateTask(task, { recurrence: 'every day', due: { date: today } })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  await Promise.all([changeAmount(habit, { add: 1 }, { today }), completeTask(task, { now, today })])
  expect(await total(habit)).toBe(3)
  expect(await total(activity)).toBe(3)
})

it('retracts the original serving after changing the activity link', async () => {
  const replacement = await createActivity({ title: 'Run', serving: 1, unit: 'km' })
  await logActivity(activity, { add: 2 }, { today })
  await completeTask(task, { now, today })
  expect(await total(activity)).toBe(5)
  await mutateMany([{ entity: 'effect', entityId: `link-${task}`, patch: { target_id: replacement } }])
  await completeUndoable(task, false)
  expect(await total(activity)).toBe(2)
  expect(await total(replacement)).toBe(0)
})

it('keeps distinct occurrences on the same completion day', async () => {
  await updateTask(task, { recurrence: 'every day', due: { date: today } })
  await completeTask(task, { now, today })
  const second = await completeUndoable(task, true, { now: now + 1, today })
  expect(await total(activity)).toBe(6)
  await undoBatch(second.entry!.id)
  expect(await total(activity)).toBe(3)
})

it('deduplicates two offline completions and only reopens the requested task', async () => {
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  const base = await db.outbox.toArray()
  await mutateMany([task, other].map((entityId) => ({ entity: 'task', entityId, patch: { completed_at: now } })))
  const all = await db.outbox.toArray()
  useDatabase(`other-links-${n++}`)
  resetDeviceId()
  await getDeviceId()
  await applyOps(base)
  await completeTask(task, { now: now + 100, today })
  await applyOps(all)
  expect(await total(activity)).toBe(6)
  await completeUndoable(task, false)
  expect(await total(activity)).toBe(3)
})

it('merges offline task check-ins once alongside manual habit progress', async () => {
  await changeAmount(habit, { add: 1 }, { today })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const base = await db.outbox.toArray()
  const original = db.name
  const { entry } = await completeUndoable(task, true, { today, now })
  const first = await db.outbox.toArray()
  useDatabase(`reverse-links-${n++}`)
  resetDeviceId()
  await getDeviceId()
  await applyOps(base)
  await completeTask(task, { today, now: now + 1 })
  await changeAmount(habit, { add: 1 }, { today })
  const second = await db.outbox.toArray()
  await applyOps(first)
  expect(await total(habit)).toBe(4)
  useDatabase(original)
  resetDeviceId()
  await applyOps(second)
  expect(await total(habit)).toBe(4)
  await undoBatch(entry!.id)
  expect(await total(habit)).toBe(4)
  expect(await total(activity)).toBe(3)
})

it.each([false, true])('fills one habit day for different offline tasks and keeps the other serving on Undo (undo winner: %s)', async (undoWinner) => {
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  await updateTask(habit, { habit_amount: 2 })
  if (undoWinner) await changeAmount(habit, { add: 1 }, { today })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const base = await db.outbox.toArray()
  const original = db.name
  const a = await completeUndoable(task, true, { today, now })
  const first = await db.outbox.toArray()
  useDatabase(`different-links-${n++}`)
  resetDeviceId()
  await getDeviceId()
  await applyOps(base)
  const b = await completeUndoable(other, true, { today, now: now + 1 })
  const second = await db.outbox.toArray()
  const check = async (ops: typeof first) => {
    await applyOps(ops)
    await applyOps(ops)
    expect(await total(habit)).toBe(2)
    expect(await total(activity)).toBe(6)
  }
  await check(first)
  const winner = db.name
  useDatabase(original)
  resetDeviceId()
  await check(second)
  if (undoWinner) {
    useDatabase(winner)
    resetDeviceId()
  }
  const entry = (undoWinner ? b : a).entry!
  await undoBatch(entry.id)
  expect(await total(activity)).toBe(3)
  expect(await total(habit)).toBe(2)
  expect(await db.tasks.get(occurrenceId(habit, today))).toMatchObject({ completed_at: expect.any(Number), deleted_at: null })
  await redoBatch(entry.id)
  expect(await total(activity)).toBe(6)
  expect(await total(habit)).toBe(2)
})

it.each([
  { timed: false, shared: true },
  { timed: true, shared: true },
  { timed: false, shared: false },
  { timed: true, shared: false },
])('undoes a task without losing a shared habit day (timed: $timed, shared: $shared)', async ({ timed, shared }) => {
  await updateTask(habit, { habit_amount: 0, habit_times: timed ? ['08:00', '20:00'] : [] })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const { entry } = await completeUndoable(task, true, { today, now })
  if (shared) {
    const other = await createTask({ title: 'Walk home' })
    await attach(other)
    await completeTask(other, { today, now: now + 1 })
  }
  const check = async (done: boolean) => {
    const record = await db.tasks.get(occurrenceId(habit, today))
    expect(!!record?.completed_at && !record.deleted_at).toBe(done)
    expect((await db.tasks.get(habit))?.due?.date).toBe(done ? '2026-10-13' : today)
    const instances = await db.habitInstances.where('series_id').equals(habit).toArray()
    expect(instances.filter((i) => !i.deleted_at && i.outcome === 'done')).toHaveLength(done && timed ? 2 : 0)
  }
  await check(true)
  await undoBatch(entry!.id)
  expect(await total(activity)).toBe(shared ? 3 : 0)
  await check(shared)
  await redoBatch(entry!.id)
  expect(await total(activity)).toBe(shared ? 6 : 3)
  await check(true)
})

it.each(['binary', 'timed', 'amount', 'terminal'])('reverses a shared %s day only with its last task, in either order', async (kind) => {
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  await updateTask(habit, { habit_amount: kind === 'amount' ? 3 : 0, habit_times: kind === 'timed' ? ['08:00', '20:00'] : [] })
  const moved = occurrenceId(habit, '2026-10-11')
  if (kind === 'amount') {
    await changeAmount(habit, { add: 1 }, { today })
    await db.tasks.put({ ...(await db.tasks.get(habit))!, id: moved, series_id: habit, occurrence_date: '2026-10-11', habit: false, recurrence: null })
  }
  if (kind === 'timed') await checkInInstance(habit, '08:00', false, { today })
  if (kind === 'terminal') await updateTask(habit, { recurrence: `every day until ${today}` })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const a = (await completeUndoable(task, true, { today, now })).entry!.id
  const b = (await completeUndoable(other, true, { today, now: now + 1 })).entry!.id
  const check = async (count: number) => {
    expect(await total(activity)).toBe(count * 3)
    if (kind === 'terminal') {
      expect(!!(await db.tasks.get(habit))?.completed_at).toBe(count > 0)
      return
    }
    const record = await db.tasks.get(occurrenceId(habit, today))
    expect(!!record?.completed_at && !record.deleted_at).toBe(count > 0)
    expect((await db.tasks.get(habit))?.due?.date).toBe(count ? '2026-10-13' : today)
    const instances = await db.habitInstances.where('series_id').equals(habit).toArray()
    if (kind === 'timed') expect(instances.filter((i) => !i.deleted_at && i.outcome === 'done').map((i) => i.time).sort())
      .toEqual(count ? ['08:00', '20:00'] : ['08:00'])
    if (kind === 'amount') {
      expect(await total(habit)).toBe(count ? 3 : 1)
      expect(!!(await db.tasks.get(moved))?.deleted_at).toBe(count > 0)
    }
  }
  await check(2)
  for (const [first, last, redoFirst, redoLast] of [[a, b, b, a], [b, a, b, a], [a, b, a, b]]) {
    await undoBatch(first)
    await check(1)
    await undoBatch(last)
    await check(0)
    await redoBatch(redoFirst)
    await check(1)
    await redoBatch(redoLast)
    await check(2)
  }
})

it('previews the moved time of a linked check-in rather than its original key', async () => {
  await updateTask(habit, { habit_amount: 0, habit_times: ['08:00', '20:00'] })
  await moveInstance(habit, '08:00', '08:30', { today, now })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const review = await reviewChangeSet(await linkedChanges([{ entity: 'task', entityId: task, patch: { completed_at: now } }]))
  const times = review.items.filter((i) => i.change.entity === 'habit_instance').flatMap((i) => i.lines)
  expect(times).toEqual([expect.stringContaining('08:30'), expect.stringContaining('20:00')])
})

it.each([true, false])('undoes a rename only with its own contributor (rename first: %s)', async (renameFirst) => {
  await updateTask(habit, { habit_amount: 0 })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  const complete = async (entityId: string, rename: boolean) => {
    const proposal = await linkedChanges([{ entity: 'task', entityId, patch: { completed_at: now } }])
    if (rename) {
      const series = proposal.find((c) => c.entityId === habit)
      if (series) series.patch.title = 'Stretch'
      else proposal.push({ entity: 'task', entityId: habit, patch: { title: 'Stretch' } })
    }
    return (await applyChanges(proposal))!.id
  }
  const a = await complete(task, renameFirst)
  const b = await complete(other, !renameFirst)
  const renamed = renameFirst ? a : b
  const plain = renameFirst ? b : a
  const check = async (title: string, date: string) => expect(await db.tasks.get(habit)).toMatchObject({ title, due: { date } })
  for (const [first, last] of [[renamed, plain], [plain, renamed]]) {
    await undoBatch(first)
    await check(first === renamed ? 'Move' : 'Stretch', '2026-10-13')
    await undoBatch(last)
    await check('Move', today)
    await redoBatch(first)
    await check(first === renamed ? 'Stretch' : 'Move', '2026-10-13')
    await redoBatch(last)
    await check('Stretch', '2026-10-13')
  }
})

async function sharedReschedule(interveningDate?: string) {
  await updateTask(habit, { habit_amount: 0 })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  const complete = (entityId: string) => linkedChanges([{ entity: 'task', entityId, patch: { completed_at: now } }])
  const a = (await applyChanges(await complete(task)))!.id
  if (interveningDate) await updateTask(habit, { due: { date: interveningDate } })
  const second = await complete(other)
  second.push({ entity: 'task', entityId: habit, patch: { due: { date: '2026-10-16' } } })
  return [a, (await applyChanges(second))!.id]
}

it('keeps the reviewed check-in group when its link changes before confirmation', async () => {
  const link = (reverse: boolean) => mutateMany(activityEdits(habit, [{ id: activity, reverse }]))
  await link(true)
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  const preview = async (entityId: string) => reviewChangeSet(await linkedChanges([{ entity: 'task', entityId, patch: { completed_at: now } }]))
  const confirm = async (review: Awaited<ReturnType<typeof preview>>) => (await applyChanges(
    (await refreshReview(review)).items.filter((i) => i.checked).map((i) => i.change)))!.id
  const review = await preview(task)
  await link(false)
  const a = await confirm(review)
  await link(true)
  const b = await confirm(await preview(other))
  await undoBatch(a)
  expect(await total(habit)).toBe(3)
  await undoBatch(b)
  expect(await total(habit)).toBe(0)
  expect((await db.tasks.get(habit))?.due?.date).toBe(today)
  expect((await db.tasks.get(occurrenceId(habit, today)))?.completed_at).toBeFalsy()
})

async function threeContributors(interveningDate?: string) {
  const [a, b] = await sharedReschedule(interveningDate)
  const third = await createTask({ title: 'Walk again' })
  await attach(third)
  const proposal = await linkedChanges([{ entity: 'task', entityId: third, patch: { completed_at: now } }])
  proposal.push({ entity: 'task', entityId: habit, patch: { due: { date: '2026-10-17' } } })
  const c = (await applyChanges(proposal))!.id
  return { a, b, c }
}

async function reviewedContribution(entityId: string, declineHabit = false) {
  const changes = await linkedChanges([{ entity: 'task', entityId, patch: { completed_at: now } }])
  const review = await reviewChangeSet(changes)
  if (declineHabit) {
    for (const item of review.items) {
      item.checked = item.change.entityId === entityId || item.change.patch.device === `task:${entityId}`
    }
  }
  const fresh = await refreshReview(review)
  return (await applyChanges(fresh.items.filter((i) => i.checked).map((i) => i.change)))!.id
}

it.each(['disabled', 'redirected', 'action'])('honours recorded contributors after a link change (%s)', async (kind) => {
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const a = await reviewedContribution(task)
  const b = kind === 'action' ? (await completeUndoable(other, true, { today, now })).entry!.id : await reviewedContribution(other)
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: false }]))
  if (kind === 'redirected') {
    const replacement = await createActivity({ title: 'Run', serving: 1, unit: 'km' })
    await mutateMany(activityEdits(habit, [{ id: replacement, reverse: true }]))
  }
  for (const [first, last] of [[a, b], [b, a]]) {
    await undoBatch(first)
    expect(await total(habit)).toBe(3)
    expect((await db.tasks.get(habit))?.due?.date).toBe('2026-10-13')
    await undoBatch(last)
    expect(await total(habit)).toBe(0)
    expect((await db.tasks.get(habit))?.due?.date).toBe(today)
    await redoBatch(first)
    await redoBatch(last)
  }
})

it.each([true, false])('does not count a declined check-in as a contributor (declined first: %s)', async (declinedFirst) => {
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const a = await reviewedContribution(task, true)
  expect(await total(activity)).toBe(3)
  expect(await total(habit)).toBe(0)
  const b = await reviewedContribution(other)
  const [first, last] = declinedFirst ? [a, b] : [b, a]
  for (let round = 0; round < 2; round++) {
    await undoBatch(first)
    expect(await total(activity)).toBe(3)
    expect(await total(habit)).toBe(declinedFirst ? 3 : 0)
    await undoBatch(last)
    expect(await total(habit)).toBe(0)
    expect((await db.tasks.get(habit))?.due?.date).toBe(today)
    await redoBatch(a)
    expect(await total(habit)).toBe(0)
    await redoBatch(b)
    expect(await total(habit)).toBe(3)
  }
})

it.each([[false, false], [true, false], [true, true]])('respects a moved serving’s check-in (expired: %s, accepted: %s)', async (expired, agreed) => {
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const first = await reviewedContribution(task, !agreed)
  const original = await db.habitTallies.where('series_id').equals(activity).first()
  const date = '2026-10-11'
  await editActivityLog(original!, { date, amount: 3, note: '' }, today)
  const accepted = await reviewedContribution(other)
  if (agreed) await mutateMany(activityEdits(habit, [{ id: activity, reverse: false }]))
  if (expired) {
    const unrelated = await createTask({ title: 'Notes' })
    for (let i = 0; i < 18; i++) {
      await applyChanges([{ entity: 'task', entityId: unrelated, patch: { title: `Notes ${i}` } }])
    }
    expect(await db.assistantUndo.get(first)).toBeUndefined()
    expect(await db.assistantUndo.get(accepted)).toBeDefined()
  }
  expect(await total(habit)).toBe(3)
  await undoBatch(accepted)
  expect(dayTotals(activity, await db.habitTallies.toArray()).get(date)).toBe(3)
  expect(await total(habit)).toBe(agreed ? 3 : 0)
})

it.each([true, false])('remembers participation after the first contributor leaves Undo (accepted: %s)', async (accepted) => {
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const a = await reviewedContribution(task, !accepted)
  const b = await reviewedContribution(other)
  if (accepted) await mutateMany(activityEdits(habit, [{ id: activity, reverse: false }]))
  const unrelated = await createTask({ title: 'Notes' })
  for (let i = 0; i < 19; i++) {
    await applyChanges([{ entity: 'task', entityId: unrelated, patch: { title: `Notes ${i}` } }])
  }
  expect(await db.assistantUndo.get(a)).toBeUndefined()
  expect(await db.assistantUndo.get(b)).toBeDefined()
  await undoBatch(b)
  expect(await total(activity)).toBe(3)
  expect(await total(habit)).toBe(accepted ? 3 : 0)
})

it('keeps a shared check-in through disabling and restoring the link', async () => {
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  const link = (reverse: boolean) => mutateMany(activityEdits(habit, [{ id: activity, reverse }]))
  await link(true)
  const a = await reviewedContribution(task)
  const b = await reviewedContribution(other)
  await link(false)
  await link(true)
  await undoBatch(a)
  expect(await total(habit)).toBe(3)
  await undoBatch(b)
  expect(await total(habit)).toBe(0)
})

it('does not count a recorded contributor whose serving was removed', async () => {
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const a = await reviewedContribution(task)
  await reviewedContribution(other)
  await updateTask(other, { completed_at: null })
  await undoBatch(a)
  expect(await total(activity)).toBe(0)
  expect(await total(habit)).toBe(0)
})

it('still recognises a revived task serving after Redo changes its clock', async () => {
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  await completeTask(other, { today, now })
  await updateTask(other, { completed_at: null })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const a = await reviewedContribution(task)
  const b = (await completeUndoable(other, true, { now, today })).entry!.id
  await undoBatch(b)
  await redoBatch(b)
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: false }]))
  await undoBatch(a)
  expect(await total(habit)).toBe(3)
  await undoBatch(b)
  expect(await total(habit)).toBe(0)
})

it('tracks participation per habit and keeps a manual date through a link change', async () => {
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  const stretch = await createTask({ title: 'Stretch', recurrence: 'every day', due: { date: today } })
  await updateTask(stretch, { habit: true })
  await mutateMany([habit, stretch].flatMap((id) => activityEdits(id, [{ id: activity, reverse: true }])))
  const preview = await reviewChangeSet(await linkedChanges([{ entity: 'task', entityId: task, patch: { completed_at: now } }]))
  const accepted = preview.items.filter(({ change }) => change.entityId !== stretch && change.entityId !== occurrenceId(stretch, today))
  const a = (await applyChanges(accepted.map((i) => i.change)))!.id
  const b = await reviewedContribution(other)
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: false }]))
  await updateTask(habit, { due: { date: '2026-10-19' } })
  await undoBatch(b)
  expect((await db.tasks.get(stretch))?.due?.date).toBe(today)
  expect(await total(habit)).toBe(3)
  await undoBatch(a)
  expect(await total(habit)).toBe(0)
  expect((await db.tasks.get(habit))?.due?.date).toBe('2026-10-19')
})

it.each(['abc', 'bca', 'cba', 'acb', 'bac', 'cab'])('undoes contributor reschedules in order %s', async (order) => {
  const actors = await threeContributors()
  const active = new Map(Object.entries(actors))
  for (const actor of order) {
    await undoBatch(active.get(actor)!)
    active.delete(actor)
    const expected = active.has('c') ? '2026-10-17' : active.has('b') ? '2026-10-16' : active.has('a') ? '2026-10-13' : today
    expect((await db.tasks.get(habit))?.due?.date).toBe(expected)
  }
  for (const id of [...order].reverse()) await redoBatch(actors[id as keyof typeof actors])
  expect((await db.tasks.get(habit))?.due?.date).toBe('2026-10-17')
  for (const id of order) await undoBatch(actors[id as keyof typeof actors])
  expect((await db.tasks.get(habit))?.due?.date).toBe(today)
})

it('restores the generated date when undoing a server follow-up with another contributor', async () => {
  await updateTask(habit, { habit_amount: 0 })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  const proposal = await linkedChanges([{ entity: 'task', entityId: task, patch: { completed_at: now } }])
  const series = proposal.find((change) => change.entityId === habit)!
  series.linkedDates = { due: series.patch.due }
  series.patch = { ...series.patch, due: { date: '2026-10-16' } }
  const first = (await applyChanges(proposal))!.id
  const second = await reviewedContribution(other)
  expect((await db.tasks.get(habit))?.due?.date).toBe('2026-10-16')
  await undoBatch(first)
  expect((await db.tasks.get(habit))?.due?.date).toBe('2026-10-13')
  await undoBatch(second)
  expect((await db.tasks.get(habit))?.due?.date).toBe(today)
})

it('stops a chain of contributor reschedules at a hand edit', async () => {
  const { a, b, c } = await threeContributors('2026-10-15')
  for (const id of [a, b, c]) await undoBatch(id)
  expect((await db.tasks.get(habit))?.due?.date).toBe('2026-10-15')
})

it.each([true, false])('keeps an explicit reschedule separate from the shared advance (undo reschedule first: %s)', async (rescheduleFirst) => {
  const [a, b] = await sharedReschedule()
  const check = async (date: string) => {
    expect((await db.tasks.get(habit))?.due?.date).toBe(date)
    expect(!!(await db.tasks.get(occurrenceId(habit, today)))?.completed_at).toBe(date !== today)
  }
  const [first, last] = rescheduleFirst ? [b, a] : [a, b]
  for (const [redoFirst, redoLast] of [[a, b], [b, a]]) {
    await undoBatch(first)
    await check(rescheduleFirst ? '2026-10-13' : '2026-10-16')
    await undoBatch(last)
    await check(today)
    await redoBatch(redoFirst)
    await check(redoFirst === a ? '2026-10-13' : '2026-10-16')
    await redoBatch(redoLast)
    await check('2026-10-16')
  }
  await undoBatch(b)
  await check('2026-10-13')
  await undoBatch(a)
  await check(today)
})

it('keeps a hand edit between a generated advance and another contributor’s reschedule', async () => {
  const [a, b] = await sharedReschedule('2026-10-15')
  await undoBatch(a)
  await undoBatch(b)
  expect((await db.tasks.get(habit))?.due?.date).toBe('2026-10-15')
  await redoBatch(a)
  expect((await db.tasks.get(habit))?.due?.date).toBe('2026-10-15')
  await redoBatch(b)
  expect((await db.tasks.get(habit))?.due?.date).toBe('2026-10-16')
})

it.each(['binary', 'amount', 'timed', 'rescheduled', 'terminal'])('shares a %s check-in across reviewed assistant batches', async (kind) => {
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  await updateTask(habit, { habit_amount: kind === 'amount' ? 3 : 0, habit_times: kind === 'timed' ? ['08:00', '20:00'] : [] })
  if (kind === 'amount') await changeAmount(habit, { add: 1 }, { today })
  if (kind === 'rescheduled') {
    await updateTask(habit, { habit_times: ['08:00', '20:00'] })
    await moveInstance(habit, '08:00', '08:30', { today, now })
    await updateTask(habit, { habit_times: ['09:00', '20:00'] })
  }
  if (kind === 'terminal') await updateTask(habit, { recurrence: `every day until ${today}` })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const complete = async (entityId: string) => {
    const proposed = await linkedChanges([{ entity: 'task', entityId, patch: { completed_at: now } }])
    return (await applyChanges(proposed))!.id
  }
  const a = await complete(task)
  const b = await complete(other)
  const check = async (count: number) => {
    expect(await total(activity)).toBe(count * 3)
    const day = await db.tasks.get(kind === 'terminal' ? habit : occurrenceId(habit, today))
    expect(!!day?.completed_at && !day.deleted_at).toBe(count > 0)
    if (kind === 'amount') expect(await total(habit)).toBe(count ? 3 : 1)
    if (kind === 'timed') expect(await db.habitInstances.filter((i) => !i.deleted_at).count()).toBe(count ? 2 : 0)
    if (kind === 'rescheduled') {
      const moved = await db.habitInstances.filter((i) => i.time === '08:00').first()
      expect(moved).toMatchObject({ moved_to: '08:30', outcome: count ? 'done' : 'open', deleted_at: null })
    }
  }
  await check(2)
  for (const [first, last] of [[a, b], [b, a]]) {
    await undoBatch(first)
    await check(1)
    await undoBatch(last)
    await check(0)
    await redoBatch(first)
    await check(1)
    await redoBatch(last)
    await check(2)
  }
})

async function rescheduledFinalDay() {
  await updateTask(habit, { recurrence: `every day until ${today}`, habit_amount: 0 })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  const reviewed = async (entityId: string) => {
    const changes = await linkedChanges([{ entity: 'task', entityId, patch: { completed_at: now } }])
    const series = changes.find((c) => c.entityId === habit)
    if (series) {
      series.linkedDates = {}
      series.patch.due = { date: '2026-10-16' }
    }
    const review = await reviewChangeSet(changes)
    return (await applyChanges(review.items.filter((i) => i.checked).map((i) => i.change)))!.id
  }
  const a = await reviewed(task)
  return { a, other, reviewed }
}

it.each(['review', 'action'])('shares a rescheduled final day with a later %s in either Undo order', async (path) => {
  const { a, other, reviewed } = await rescheduledFinalDay()
  const b = path === 'review' ? await reviewed(other) : (await completeUndoable(other, true, { now, today })).entry!.id
  const check = async (complete: boolean, moved: boolean) => {
    const row = await db.tasks.get(habit)
    expect(!!row?.completed_at).toBe(complete)
    expect(row?.due?.date).toBe(moved ? '2026-10-16' : today)
  }
  await check(true, true)
  for (const [first, last] of [[a, b], [b, a]]) {
    await undoBatch(first)
    await check(true, first === b)
    await undoBatch(last)
    await check(false, false)
    await redoBatch(last)
    await check(true, last === a)
    await redoBatch(first)
    await check(true, true)
  }
})

it('recovers a legacy final-day check-in from its serving, not the changed due date', async () => {
  const { a, other, reviewed } = await rescheduledFinalDay()
  const entry = (await db.assistantUndo.get(a))!
  for (const group of entry.checkIns!) delete group.date
  await db.assistantUndo.put(entry)
  const b = await reviewed(other)
  await undoBatch(a)
  expect((await db.tasks.get(habit))?.completed_at).toBeTruthy()
  await undoBatch(b)
  expect((await db.tasks.get(habit))?.completed_at).toBeFalsy()
})

it('does not adopt the terminal completion when another task contributes on the new due date', async () => {
  const { other } = await rescheduledFinalDay()
  const b = await completeUndoable(other, true, { today: '2026-10-16', now: now + 4 * 86400000 })
  await undoBatch(b.entry!.id)
  expect((await db.tasks.get(habit))?.completed_at).toBeTruthy()
})

it('keeps a manual completion and due date that replaced a terminal check-in', async () => {
  const { a, other, reviewed } = await rescheduledFinalDay()
  await updateTask(habit, { completed_at: now + 1, due: { date: '2026-10-15' } })
  const b = await reviewed(other)
  await undoBatch(a)
  await undoBatch(b)
  expect(await db.tasks.get(habit)).toMatchObject({ completed_at: now + 1, due: { date: '2026-10-15' } })
})

it('does not adopt a manual check-in when two tasks share the day', async () => {
  await updateTask(habit, { habit_amount: 0 })
  await checkIn(habit, false, { today, now })
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const other = await createTask({ title: 'Walk home' })
  await attach(other)
  const a = await completeUndoable(task, true, { today, now })
  const b = await completeUndoable(other, true, { today, now: now + 1 })
  await undoBatch(a.entry!.id)
  await undoBatch(b.entry!.id)
  expect(await total(activity)).toBe(0)
  expect(await db.tasks.get(occurrenceId(habit, today))).toMatchObject({ completed_at: now, deleted_at: null })
})

it('keeps the shared reversal after a third contributor clears the first task’s Redo', async () => {
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const complete = async (title: string) => {
    const id = await createTask({ title })
    await attach(id)
    return (await completeUndoable(id, true, { today, now })).entry!.id
  }
  const a = (await completeUndoable(task, true, { today, now })).entry!.id
  const b = await complete('Walk home')
  await undoBatch(a)
  const c = await complete('Walk to the park')
  await undoBatch(b)
  expect(await total(habit)).toBe(3)
  await undoBatch(c)
  expect(await total(habit)).toBe(0)
  await redoBatch(b)
  expect(await total(habit)).toBe(3)
})

it('can subtract, set and undo progress filled by a linked task', async () => {
  await mutateMany(activityEdits(habit, [{ id: activity, reverse: true }]))
  const { entry } = await completeUndoable(task, true, { today, now })
  const subtract = await changeAmount(habit, { add: -1 }, { today })
  expect(await total(habit)).toBe(2)
  const set = await changeAmount(habit, { exact: 1 }, { today })
  expect(await total(habit)).toBe(1)
  await undoBatch(set!.entry.id)
  await undoBatch(subtract!.entry.id)
  expect(await total(habit)).toBe(3)
  await undoBatch(entry!.id)
  expect(await total(habit)).toBe(0)
})

it('restores a created occurrence and serving through redo and can undo again', async () => {
  await updateTask(task, { recurrence: 'every day', due: { date: today } })
  const { entry } = await completeUndoable(task, true, { today, now })
  await undoBatch(entry!.id)
  expect(await total(activity)).toBe(0)
  await redoBatch(entry!.id)
  expect((await db.tasks.get(occurrenceId(task, today)))?.completed_at).toBe(now)
  expect(await total(activity)).toBe(3)
  await undoBatch(entry!.id)
  expect(await total(activity)).toBe(0)
})

it.each([false, true])('keeps the winning completion and its serving when undoing a concurrent completion (recurring: %s)', async (recurring) => {
  if (recurring) await updateTask(task, { recurrence: 'every day', due: { date: today } })
  const id = recurring ? occurrenceId(task, today) : task
  const { entry } = await completeUndoable(task, true, { today, now })
  const ops = await db.outbox.toArray()
  const stamp = Math.max(...ops.map((op) => op.ts)) + 1
  await applyOps(ops.filter((op) => op.entity === 'habit_tally' || (op.entityId === id && op.field === 'completed_at'))
    .map((op) => ({ ...op, id: `remote-${op.id}`, device: 'other', ts: stamp,
      value: ['completed_at', 'created_at'].includes(op.field) ? now + 1 : op.value })))
  await undoBatch(entry!.id)
  expect((await db.tasks.get(id))?.completed_at).toBe(now + 1)
  expect((await db.tasks.get(id))?.deleted_at).toBeFalsy()
  expect(await total(activity)).toBe(3)
})

it('keeps just the winning day for an offline completion across midnight', async () => {
  const base = await db.outbox.toArray()
  await completeTask(task, { now, today })
  const first = await db.outbox.toArray()
  useDatabase(`late-links-${n++}`)
  resetDeviceId()
  await getDeviceId()
  await applyOps(base)
  await completeTask(task, { now: now + 86400000, today: '2026-10-13' })
  await applyOps(first)
  expect([...dayTotals(activity, await db.habitTallies.toArray()).values()]).toEqual([3])
})

it.each(['created_at', 'completed_at'])('waits for a paginated completion ending in %s', async (last) => {
  const original = db.name
  const base = await db.outbox.toArray()
  await completeTask(task, { now, today })
  useDatabase(`later-links-${n++}`)
  resetDeviceId()
  await getDeviceId()
  await applyOps(base)
  await completeTask(task, { now: now + 86400000, today: '2026-10-13' })
  const later = await db.outbox.toArray()
  useDatabase(original)
  await applyOps(later.filter((o) => o.field !== last))
  expect(await total(activity)).toBe(3)
  await applyOps(later.filter((o) => o.field === last))
  expect([...dayTotals(activity, await db.habitTallies.toArray())]).toEqual([['2026-10-13', 3]])
})

it.each([false, true])('removes a stale serving when reopen arrives first: %s', async (first) => {
  const original = db.name
  await logActivity(activity, { add: 5 }, { today })
  const base = await db.outbox.toArray()
  await completeTask(task, { now, today })
  const stale = await db.outbox.toArray()
  useDatabase(`reopen-links-${n++}`)
  resetDeviceId()
  await getDeviceId()
  await applyOps(base)
  await completeTask(task, { now: now + 86400000, today: '2026-10-13' })
  await completeUndoable(task, false)
  const reopened = await db.outbox.toArray()
  if (first) await applyOps(stale)
  else {
    useDatabase(original)
    await applyOps(reopened)
  }
  expect((await db.tasks.get(task))?.completed_at).toBeFalsy()
  expect([...dayTotals(activity, await db.habitTallies.toArray())]).toEqual([[today, 5]])
})
