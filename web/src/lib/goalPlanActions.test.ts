import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { createActivity } from './activityActions'
import { dayTotals } from './activities'
import { db, useDatabase } from './db'
import { movePlanned, planOnDay, unplan } from './goalPlanActions'
import { recordsByDate } from './habits'
import { occurrenceId } from './ids'
import { actOnOccurrence } from './occurrenceActions'
import { createTask, getDeviceId, resetDeviceId, updateTask } from './ops'
import { undoBatch } from './undo'
import { completeUndoable } from './undoActions'

// 2026-10-12 is a Monday; the habit is due on Mondays only.
const today = '2026-10-12'
const wednesday = '2026-10-14'
const thursday = '2026-10-15'
let n = 0
let gym: string
beforeEach(async () => {
  useDatabase(`goal-plan-${n++}`)
  resetDeviceId()
  await getDeviceId()
  gym = await createTask({ title: 'Gym', recurrence: 'every monday', due: { date: today } })
  await updateTask(gym, { habit: true })
})
const opts = { userId: 'me', today }

it('plans a check-in on a day the habit is not due, and a check-in that day keeps the plan', async () => {
  const r = (await planOnDay('goal', { kind: 'habit', id: gym }, wednesday, opts))!
  expect(r.id).toBe(occurrenceId(gym, wednesday))
  const record = (await db.tasks.get(r.id))!
  expect([record.plan_goal_id, record.due?.date, record.series_id, record.completed_at]).toEqual(['goal', wednesday, gym, null])
  expect(recordsByDate(gym, await db.tasks.toArray()).get(wednesday)).toBe('open')
  await actOnOccurrence(gym, wednesday, { kind: 'complete' }, { today: wednesday })
  const done = (await db.tasks.get(r.id))!
  expect(done.completed_at).not.toBeNull()
  expect(done.plan_goal_id).toBe('goal')
})

it('tags the existing check-in of a day instead of adding a second one', async () => {
  await actOnOccurrence(gym, today, { kind: 'complete' }, { today })
  const r = (await planOnDay('goal', { kind: 'habit', id: gym }, today, opts))!
  const record = (await db.tasks.get(r.id))!
  expect(record.completed_at).not.toBeNull()
  expect(record.plan_goal_id).toBe('goal')
})

it('moves a check-in to another day: the new day is planned and the old open one goes', async () => {
  const r = (await planOnDay('goal', { kind: 'habit', id: gym }, wednesday, opts))!
  const moved = (await movePlanned(r.id, thursday, { today }))!
  expect(moved.id).toBe(occurrenceId(gym, thursday))
  expect((await db.tasks.get(r.id))!.deleted_at).not.toBeNull()
  expect((await db.tasks.get(moved.id))!.plan_goal_id).toBe('goal')
})

it('plans a task on a day, Undo takes it back, moves it, and removing it keeps its day', async () => {
  const id = await createTask({ title: 'Book a scan', due: { date: '2026-11-01' } })
  const r = (await planOnDay('goal', { kind: 'task', id }, wednesday, opts))!
  expect((await db.tasks.get(id))!.due).toEqual({ date: wednesday })
  // Undo takes the plan back whole: the due date it found, and no tag.
  await undoBatch(r.entry!.id)
  expect((await db.tasks.get(id))!.due?.date).toBe('2026-11-01')
  expect((await db.tasks.get(id))!.plan_goal_id ?? null).toBeNull()
  await planOnDay('goal', { kind: 'task', id }, wednesday, opts)
  await movePlanned(id, thursday, { today })
  expect((await db.tasks.get(id))!.due).toEqual({ date: thursday })
  await unplan(id)
  const after = (await db.tasks.get(id))!
  expect([after.plan_goal_id, after.due?.date, after.deleted_at]).toEqual([null, thursday, null])
})

it('plans an activity as a task that logs it when completed, and removing it while open removes the task', async () => {
  await db.meta.put({ key: 'userId', value: 'me' })
  const salad = await createActivity({ title: 'Salad', serving: 1, unit: '' })
  const r = (await planOnDay('goal', { kind: 'activity', id: salad }, today, opts))!
  const task = (await db.tasks.get(r.id))!
  expect([task.title, task.due?.date, task.plan_goal_id]).toEqual(['Salad', today, 'goal'])
  await completeUndoable(r.id, true, { today, now: new Date(2026, 9, 12, 14).getTime() })
  expect(dayTotals(salad, await db.habitTallies.toArray()).get(today)).toBe(1)
  const other = (await planOnDay('goal', { kind: 'activity', id: salad }, thursday, opts))!
  await unplan(other.id)
  expect((await db.tasks.get(other.id))!.deleted_at).not.toBeNull()
})
