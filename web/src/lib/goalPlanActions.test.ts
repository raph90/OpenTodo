import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { createActivity } from './activityActions'
import { dayTotals } from './activities'
import { db, setMeta, useDatabase } from './db'
import { completePlanned, movePlanned, planOnDays, setPlannedDay, unplan } from './goalPlanActions'
import { planGoals } from './goalPlan'
import { recordsByDate } from './habits'
import { occurrenceId } from './ids'
import { actOnOccurrence } from './occurrenceActions'
import { createTask, getDeviceId, mutateMany, resetDeviceId, updateTask } from './ops'
import { planUncheck } from './habitLog'
import { taskActivityEdit } from './activityLinks'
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
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts))!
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
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [today], opts))!
  const record = (await db.tasks.get(r.id))!
  expect(record.completed_at).not.toBeNull()
  expect(record.plan_goal_id).toBe('goal')
})

it('moves a check-in to another day: the new day is planned and the old open one goes', async () => {
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts))!
  const moved = (await movePlanned(r.id, thursday, { today }))!
  expect(moved.id).toBe(occurrenceId(gym, thursday))
  expect((await db.tasks.get(r.id))!.deleted_at).not.toBeNull()
  expect((await db.tasks.get(moved.id))!.plan_goal_id).toBe('goal')
})

it('plans a task on a day, Undo takes it back, moves it, and removing it keeps its day', async () => {
  const id = await createTask({ title: 'Book a scan', due: { date: '2026-11-01' } })
  const r = (await planOnDays('goal', { kind: 'task', id }, [wednesday], opts))!
  expect((await db.tasks.get(id))!.due).toEqual({ date: wednesday })
  // Undo takes the plan back whole: the due date it found, and no tag.
  await undoBatch(r.entry!.id)
  expect((await db.tasks.get(id))!.due?.date).toBe('2026-11-01')
  expect((await db.tasks.get(id))!.plan_goal_id ?? null).toBeNull()
  await planOnDays('goal', { kind: 'task', id }, [wednesday], opts)
  await movePlanned(id, thursday, { today })
  expect((await db.tasks.get(id))!.due).toEqual({ date: thursday })
  await unplan(id)
  const after = (await db.tasks.get(id))!
  expect([after.plan_goal_id, after.due?.date, after.deleted_at]).toEqual([null, thursday, null])
})

it('plans an activity as a task that logs it when completed, and removing it while open removes the task', async () => {
  await db.meta.put({ key: 'userId', value: 'me' })
  const salad = await createActivity({ title: 'Salad', serving: 1, unit: '' })
  const r = (await planOnDays('goal', { kind: 'activity', id: salad }, [today], opts))!
  const task = (await db.tasks.get(r.id))!
  expect([task.title, task.due?.date, task.plan_goal_id]).toEqual(['Salad', today, 'goal'])
  await completeUndoable(r.id, true, { today, now: new Date(2026, 9, 12, 14).getTime() })
  expect(dayTotals(salad, await db.habitTallies.toArray()).get(today)).toBe(1)
  const other = (await planOnDays('goal', { kind: 'activity', id: salad }, [thursday], opts))!
  await unplan(other.id)
  expect((await db.tasks.get(other.id))!.deleted_at).not.toBeNull()
})

it('a check-in planned on the habit\'s own scheduled day can be checked in from Today and Habits', async () => {
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [today], opts))!
  await actOnOccurrence(gym, today, { kind: 'complete' }, { today })
  const done = (await db.tasks.get(r.id))!
  expect(done.completed_at).not.toBeNull()
  expect(done.plan_goal_id).toBe('goal')
  expect(recordsByDate(gym, await db.tasks.toArray()).get(today)).toBe('done')
})

it('the plan\'s own check button completes a planned check-in', async () => {
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [today], opts))!
  await completePlanned(r.id, { today })
  expect((await db.tasks.get(r.id))!.completed_at).not.toBeNull()
})

it('taking back a planned check-in reopens it on the plan', async () => {
  const daily = await createTask({ title: 'Walk', recurrence: 'every day', due: { date: today } })
  await updateTask(daily, { habit: true })
  const r = (await planOnDays('goal', { kind: 'habit', id: daily }, [today], opts))!
  await actOnOccurrence(daily, today, { kind: 'complete' }, { today })
  const series = (await db.tasks.get(daily))!
  const changes = planUncheck(series, await db.tasks.toArray(), today, Date.now())!
  await mutateMany(changes)
  const back = (await db.tasks.get(r.id))!
  expect([back.deleted_at, back.completed_at, back.plan_goal_id]).toEqual([null, null, 'goal'])
})

it('removing a check-in planned on a scheduled day keeps that day\'s check-in', async () => {
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [today], opts))!
  await unplan(r.id)
  const row = (await db.tasks.get(r.id))!
  expect([row.deleted_at, row.plan_goal_id ?? null]).toEqual([null, null])
})

it('removing an existing task that logs an activity keeps the task', async () => {
  await db.meta.put({ key: 'userId', value: 'me' })
  const salad = await createActivity({ title: 'Salad', serving: 1, unit: '' })
  const id = await createTask({ title: 'Make a salad', due: { date: today } })
  await mutateMany([taskActivityEdit(id, salad, 'me')])
  await planOnDays('goal', { kind: 'task', id }, [wednesday], opts)
  await unplan(id)
  const row = (await db.tasks.get(id))!
  expect([row.deleted_at, row.plan_goal_id ?? null, row.due?.date]).toEqual([null, null, wednesday])
})

it('planning a day whose record the Calendar moved brings it back to that day', async () => {
  const id = occurrenceId(gym, wednesday)
  await mutateMany([{ entity: 'task', entityId: id, patch: { title: 'Gym', series_id: gym, occurrence_date: wednesday, due: { date: thursday }, created_at: 1, deleted_at: null, completed_at: null } }])
  await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts)
  expect((await db.tasks.get(id))!.due?.date).toBe(wednesday)
})

it('an extra planned check-in shows on Today on its day', async () => {
  const { stripHabits } = await import('../app/habits/TodayStrip')
  await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts)
  // The Monday habit's series stands on next Monday.
  await mutateMany([{ entity: 'task', entityId: gym, patch: { due: { date: '2026-10-19' } } }])
  expect(stripHabits(await db.tasks.toArray(), wednesday).map((h) => h.task.id)).toContain(gym)
})

it('a check-in planned for a second goal is on both plans; taking it off one keeps it on the other (goal-plan-goals)', async () => {
  const a = (await planOnDays('fit', { kind: 'habit', id: gym }, [wednesday], opts))!
  const b = (await planOnDays('calm', { kind: 'habit', id: gym }, [wednesday], opts))!
  expect(b.id).toBe(a.id)
  let record = (await db.tasks.get(a.id))!
  expect([record.plan_goal_id, record.plan_goal_ids]).toEqual(['fit', ['calm']])
  // Planning it again for the same goal changes nothing.
  await planOnDays('calm', { kind: 'habit', id: gym }, [wednesday], opts)
  expect((await db.tasks.get(a.id))!.plan_goal_ids).toEqual(['calm'])
  // Moved, the new day's check-in keeps both goals.
  const moved = (await movePlanned(a.id, thursday, { today }))!
  record = (await db.tasks.get(moved.id))!
  expect([record.plan_goal_id, record.plan_goal_ids]).toEqual(['fit', ['calm']])
  // Off the first goal's plan: still open, on the second's, which takes the first place.
  await unplan(moved.id, Date.now(), 'fit')
  record = (await db.tasks.get(moved.id))!
  expect([record.deleted_at, record.plan_goal_id, record.plan_goal_ids]).toEqual([null, 'calm', []])
  // Off the last one: the open check-in the plan made goes.
  await unplan(moved.id, Date.now(), 'calm')
  expect((await db.tasks.get(moved.id))!.deleted_at).not.toBeNull()
})

it('plans a habit on several days in one step, skipping a day it is already planned, and one Undo takes them all back (goal-plan-days)', async () => {
  await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts)
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday, thursday, '2026-10-16'], opts))!
  expect(r.label).toBe('Planned Gym on 3 days')
  for (const d of [wednesday, thursday, '2026-10-16']) expect((await db.tasks.get(occurrenceId(gym, d)))!.plan_goal_id).toBe('goal')
  await undoBatch(r.entry!.id)
  expect((await db.tasks.get(occurrenceId(gym, wednesday)))!.plan_goal_id).toBe('goal')
  for (const d of [thursday, '2026-10-16']) {
    const row = await db.tasks.get(occurrenceId(gym, d))
    expect(!row || !!row.deleted_at || !row.plan_goal_id).toBe(true)
  }
})

it('a task planned on three days is the task on the first and a copy on each of the others', async () => {
  const id = await createTask({ title: 'Stretch', description: 'Ten minutes', labels: ['l1'], priority: 2 })
  await planOnDays('goal', { kind: 'task', id }, ['2026-10-16', wednesday, thursday], opts)
  const planned = (await db.tasks.toArray()).filter((x) => x.plan_goal_id === 'goal' && !x.deleted_at)
  expect(planned.map((x) => x.due?.date).sort()).toEqual([wednesday, thursday, '2026-10-16'])
  expect((await db.tasks.get(id))!.due?.date).toBe(wednesday)
  for (const x of planned) expect([x.title, x.description, x.labels, x.priority]).toEqual(['Stretch', 'Ten minutes', ['l1'], 2])
})

it('an activity planned on two days is a task on each, and planning it again adds none', async () => {
  const salad = await createActivity({ title: 'Salad', serving: 1, unit: '' })
  await planOnDays('goal', { kind: 'activity', id: salad }, [wednesday, thursday], opts)
  await planOnDays('goal', { kind: 'activity', id: salad }, [wednesday, thursday], opts)
  const planned = (await db.tasks.toArray()).filter((x) => x.plan_goal_id === 'goal' && !x.deleted_at && x.title === 'Salad')
  expect(planned.map((x) => x.due?.date).sort()).toEqual([wednesday, thursday])
})

it('a task batch planned twice adds no second copies, and the copies keep the rich notes (goal-plan-days)', async () => {
  const id = await createTask({ title: 'Stretch', description: 'Ten minutes' })
  await updateTask(id, { notes_doc: '{"type":"doc","content":[]}' })
  await planOnDays('goal', { kind: 'task', id }, [wednesday, thursday], opts)
  await planOnDays('goal', { kind: 'task', id }, [wednesday, thursday], opts)
  const planned = (await db.tasks.toArray()).filter((x) => x.plan_goal_id === 'goal' && !x.deleted_at)
  expect(planned.map((x) => x.due?.date).sort()).toEqual([wednesday, thursday])
  expect(planned.find((x) => x.id !== id)!.notes_doc).toBe('{"type":"doc","content":[]}')
})

it('an activity planned on a day for a second goal is the same task on both plans (goal-plan-goals)', async () => {
  const salad = await createActivity({ title: 'Salad', serving: 1, unit: '' })
  await planOnDays('a', { kind: 'activity', id: salad }, [wednesday], opts)
  await planOnDays('b', { kind: 'activity', id: salad }, [wednesday], opts)
  const planned = (await db.tasks.toArray()).filter((x) => !x.deleted_at && x.title === 'Salad' && x.due?.date === wednesday)
  expect(planned).toHaveLength(1)
  expect(planGoals(planned[0])).toEqual(['a', 'b'])
})

it("a check-in moved onto a day already planned for another goal keeps that day's goals (goal-plan-goals)", async () => {
  const a = (await planOnDays('fit', { kind: 'habit', id: gym }, [wednesday], opts))!
  const b = (await planOnDays('calm', { kind: 'habit', id: gym }, [thursday], opts))!
  const moved = (await movePlanned(a.id, thursday, { today }))!
  expect(moved.id).toBe(b.id)
  expect(planGoals((await db.tasks.get(b.id))!).sort()).toEqual(['calm', 'fit'])
})

// goal-plan-check-ins: a planned check-in's day set from the plan, each one undoable step.
it('sets a planned check-in failed, skipped, tiny or done, and choosing clear reopens it', async () => {
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts))!
  const state = async () => {
    const x = (await db.tasks.get(r.id))!
    return { done: !!x.completed_at, skipped: !!x.skipped, failed: !!x.failed, tiny: !!x.tiny, goal: x.plan_goal_id, deleted: !!x.deleted_at }
  }
  const failed = (await setPlannedDay(r.id, 'failed', { today }))!
  expect(await state()).toEqual({ done: true, skipped: true, failed: true, tiny: false, goal: 'goal', deleted: false })
  expect(recordsByDate(gym, await db.tasks.toArray()).get(wednesday)).toBe('failed')
  await undoBatch(failed.entry!.id)
  expect(await state()).toMatchObject({ done: false, skipped: false, failed: false })
  await setPlannedDay(r.id, 'skipped', { today })
  expect(await state()).toMatchObject({ done: true, skipped: true, failed: false })
  await setPlannedDay(r.id, 'tiny', { today })
  expect(await state()).toMatchObject({ done: true, skipped: false, failed: false, tiny: true })
  await setPlannedDay(r.id, 'done', { today })
  expect(await state()).toMatchObject({ done: true, skipped: false, tiny: false })
  // Clear reopens the check-in: it stays on the plan, open.
  await setPlannedDay(r.id, 'clear', { today })
  expect(await state()).toEqual({ done: false, skipped: false, failed: false, tiny: false, goal: 'goal', deleted: false })
  await setPlannedDay(r.id, 'failed', { today })
  await setPlannedDay(r.id, 'clear', { today })
  expect(await state()).toEqual({ done: false, skipped: false, failed: false, tiny: false, goal: 'goal', deleted: false })
})

// PR 192 review: Tiny version on an open planned check-in is recorded as tiny, and Done or reopening resets it.
it('Tiny version on an open planned check-in records tiny; reopening and Done clear it', async () => {
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts))!
  await setPlannedDay(r.id, 'tiny', { today })
  expect(await db.tasks.get(r.id)).toMatchObject({ tiny: true, completed_at: expect.any(Number) })
  await setPlannedDay(r.id, 'clear', { today })
  expect(await db.tasks.get(r.id)).toMatchObject({ tiny: false, completed_at: null, plan_goal_id: 'goal' })
  await setPlannedDay(r.id, 'done', { today })
  expect(await db.tasks.get(r.id)).toMatchObject({ tiny: false, completed_at: expect.any(Number) })
})

// PR 192 review: reopening an amount habit's planned day zeroes the day's tallies, so Habits reads it open too.
it('reopening a planned check-in of an amount habit zeroes that day\'s tallies, with Undo', async () => {
  await updateTask(gym, { habit_amount: 2, habit_step: 1 })
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts))!
  await mutateMany([{ entity: 'habit_tally', entityId: 'tally-1', patch: { series_id: gym, date: wednesday, device: 'd', count: 2, created_at: 1, deleted_at: null } }])
  await setPlannedDay(r.id, 'done', { today })
  const cleared = (await setPlannedDay(r.id, 'clear', { today }))!
  expect((await db.habitTallies.get('tally-1'))!.count).toBe(0)
  expect((await db.tasks.get(r.id))!.completed_at).toBeNull()
  await undoBatch(cleared.entry!.id)
  expect((await db.habitTallies.get('tally-1'))!.count).toBe(2)
})

// PR 193 review: a full completion of a record from its circle is not tiny, whatever an earlier one left.
it('Tiny, then the circle reopens and completes again: the day is done, not tiny', async () => {
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts))!
  await setPlannedDay(r.id, 'tiny', { today })
  await completeUndoable(r.id, false)
  await completeUndoable(r.id, true, { today })
  expect(await db.tasks.get(r.id)).toMatchObject({ tiny: false, completed_at: expect.any(Number) })
})

// PR 193 review: a habit with several times a day: Done and Tiny on the plan set the day's instances too, with Undo.
it('Done and Tiny on a planned check-in of a multi-time habit set every instance of the day', async () => {
  await updateTask(gym, { habit_times: ['09:00', '18:00'] })
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts))!
  const outcomes = async () => (await db.habitInstances.toArray()).filter((i) => i.date === wednesday && !i.deleted_at).map((i) => i.outcome).sort()
  const done = (await setPlannedDay(r.id, 'done', { today }))!
  expect(await outcomes()).toEqual(['done', 'done'])
  await setPlannedDay(r.id, 'tiny', { today })
  expect(await outcomes()).toEqual(['tiny', 'tiny'])
  await setPlannedDay(r.id, 'clear', { today })
  expect(await outcomes()).toEqual([])
  expect(done.entry).toBeTruthy()
})

// PR 193 review: the plan's circle on a multi-time habit's check-in reopens its instances too, so Habits can check in again.
it('menu Done, then the circle reopens the day with its instances, and checking in again works', async () => {
  await updateTask(gym, { habit_times: ['09:00', '18:00'] })
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts))!
  const live = async () => (await db.habitInstances.toArray()).filter((i) => i.date === wednesday && !i.deleted_at)
  await setPlannedDay(r.id, 'done', { today })
  expect(await live()).toHaveLength(2)
  await completePlanned(r.id, { done: false, today })
  expect(await live()).toHaveLength(0)
  expect((await db.tasks.get(r.id))!.completed_at).toBeNull()
  await completePlanned(r.id, { done: true, today })
  expect((await live()).map((i) => i.outcome)).toEqual(['done', 'done'])
})

// PR 193 review: a slip is not a serving of the habit's linked activity, through Slipped, Clear and Undo.
it('rejects a slip or skip on a future avoidance day but still allows Clear', async () => {
  await updateTask(gym, { habit_mode: 'avoid' })
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts))!
  expect((await completePlanned(r.id, { today })).entry).toBeNull()
  expect(await setPlannedDay(r.id, 'skipped', { today })).toBeNull()
  expect((await db.tasks.get(r.id))?.completed_at).toBeNull()
  await setPlannedDay(r.id, 'slipped', { today: wednesday })
  expect((await db.tasks.get(r.id))?.slipped).toBe(true)
  await setPlannedDay(r.id, 'clear', { today })
  expect((await db.tasks.get(r.id))?.completed_at).toBeNull()
})

it('Slipped on a planned avoidance check-in logs no serving of its linked activity', async () => {
  const today = wednesday
  await updateTask(gym, { habit_mode: 'avoid' })
  const sweets = await createActivity({ title: 'Sweets', serving: 1, unit: '' })
  await mutateMany([{ entity: 'effect', entityId: 'slip-link', patch: { source_kind: 'habit', source_id: gym, target_kind: 'activity', target_id: sweets, trigger: '', created_at: 1 } }])
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts))!
  const total = async () => dayTotals(sweets, await db.habitTallies.toArray()).get(wednesday) ?? 0
  const slipped = await setPlannedDay(r.id, 'slipped', { today })
  expect((await db.tasks.get(r.id))!.slipped).toBe(true)
  expect(await total()).toBe(0)
  await setPlannedDay(r.id, 'clear', { today })
  expect(await total()).toBe(0)
  await undoBatch(slipped!.entry!.id)
  expect(await total()).toBe(0)
})

it('a planned Avoid day rejects Done and writes one complete outcome after competing edits', async () => {
  const today = wednesday
  await updateTask(gym, { habit_mode: 'avoid' })
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts))!
  expect(await setPlannedDay(r.id, 'done', { today })).toBeNull()
  await completePlanned(r.id, { today })
  expect((await db.tasks.get(r.id))!.slipped).toBe(true)
  await Promise.all([setPlannedDay(r.id, 'failed', { today }), setPlannedDay(r.id, 'skipped', { today })])
  const day = (await db.tasks.get(r.id))!
  expect(day.slipped).not.toBe(day.skipped)
  expect(day.failed).toBe(false)
  await completePlanned(r.id, { today })
  expect((await db.tasks.get(r.id))!.completed_at).toBeNull()
})

// PR 192 review: Done and Clear at once leave the day whole, never done with its times pending.
it('Done and Clear on a multi-time check-in at once leave the record and its instances agreeing', async () => {
  await updateTask(gym, { habit_times: ['09:00', '18:00'] })
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts))!
  await setPlannedDay(r.id, 'done', { today })
  await Promise.all([setPlannedDay(r.id, 'clear', { today }), setPlannedDay(r.id, 'done', { today })])
  const live = (await db.habitInstances.toArray()).filter((i) => i.date === wednesday && !i.deleted_at)
  const record = (await db.tasks.get(r.id))!
  if (record.completed_at) expect(live.map((i) => i.outcome)).toEqual(['done', 'done'])
  else expect(live).toHaveLength(0)
})

// PR 193 review: Failed, Skipped or Slipped on an open check-in stop its running timer, as Done does.
it('Failed on a tracked check-in ends its running timer in the same step', async () => {
  await setMeta('userId', 'me')
  const r = (await planOnDays('goal', { kind: 'habit', id: gym }, [wednesday], opts))!
  await mutateMany([{ entity: 'time_entry', entityId: 'te1', patch: { task_id: r.id, user_id: 'me', started_at: 500, ended_at: null, created_at: 500 } }])
  await setPlannedDay(r.id, 'failed', { today, now: 9000 })
  expect((await db.timeEntries.get('te1'))!.ended_at).toBe(9000)
})

// PR 192 review: Done on a habit's last planned check-in lets repair complete the habit; reopening
// the check-in restores the habit in the same step, so it can be logged again; a habit ended
// on its own before the check-in stays ended.
it('reopening the last planned check-in of a habit that ends today restores the habit, and it logs again', async () => {
  const last = await createTask({ title: 'Swim', recurrence: 'every day until 2026-10-12', due: { date: today } })
  await updateTask(last, { habit: true })
  const r = (await planOnDays('goal', { kind: 'habit', id: last }, [today], opts))!
  await setPlannedDay(r.id, 'done', { today, now: 1000 })
  const { planRepair } = await import('./seriesPlan')
  await mutateMany(planRepair((await db.tasks.get(last))!, await db.tasks.toArray(), today, 1001))
  expect((await db.tasks.get(last))!.completed_at).not.toBeNull()
  await setPlannedDay(r.id, 'clear', { today, now: 2000 })
  expect((await db.tasks.get(last))!.completed_at).toBeNull()
  await actOnOccurrence(last, today, { kind: 'complete' }, { today })
  expect((await db.tasks.get(r.id))!.completed_at).not.toBeNull()
})

it('reopening a planned check-in leaves a habit ended before it ended', async () => {
  const last = await createTask({ title: 'Swim', recurrence: 'every day until 2026-10-12', due: { date: today } })
  await updateTask(last, { habit: true })
  const r = (await planOnDays('goal', { kind: 'habit', id: last }, [today], opts))!
  await updateTask(last, { completed_at: 500 })
  await setPlannedDay(r.id, 'done', { today, now: 1000 })
  await setPlannedDay(r.id, 'clear', { today, now: 2000 })
  expect((await db.tasks.get(last))!.completed_at).toBe(500)
})

// PR 193 review: Failed on today's planned check-in, then Check in on Habits, checks in today,
// not a later planned day.
it('Check in after Failed on today\'s planned check-in turns today Done and leaves tomorrow open', async () => {
  const daily = await createTask({ title: 'Walk', recurrence: 'every day', due: { date: today } })
  await updateTask(daily, { habit: true })
  const tomorrow = '2026-10-13'
  const r = (await planOnDays('goal', { kind: 'habit', id: daily }, [today, tomorrow], opts))!
  const todayId = occurrenceId(daily, today)
  await setPlannedDay(todayId, 'failed', { today, now: 1000 })
  const { checkIn } = await import('./habitActions')
  const done = await checkIn(daily, false, { today, now: 2000 })
  expect(done?.recordId).toBe(todayId)
  const rec = (await db.tasks.get(todayId))!
  expect([!!rec.completed_at, !!rec.skipped, !!rec.failed]).toEqual([true, false, false])
  expect((await db.tasks.get(occurrenceId(daily, tomorrow)))!.completed_at).toBeNull()
  void r
})

it('Check in after Failed on the last planned check-in of a habit repair completed turns today Done', async () => {
  const last = await createTask({ title: 'Swim', recurrence: 'every day until 2026-10-12', due: { date: today } })
  await updateTask(last, { habit: true })
  await planOnDays('goal', { kind: 'habit', id: last }, [today], opts)
  const todayId = occurrenceId(last, today)
  await setPlannedDay(todayId, 'failed', { today, now: 1000 })
  const { planRepair } = await import('./seriesPlan')
  await mutateMany(planRepair((await db.tasks.get(last))!, await db.tasks.toArray(), today, 1001))
  const { checkIn } = await import('./habitActions')
  expect((await checkIn(last, false, { today, now: 2000 }))?.recordId).toBe(todayId)
  const rec = (await db.tasks.get(todayId))!
  expect([!!rec.completed_at, !!rec.skipped, !!rec.failed]).toEqual([true, false, false])
})

// PR 193 review: Failed on a habit's last planned check-in lets repair complete the habit; Undo of
// the Failed reopens the check-in and the habit with it.
it('Undo of Failed on the last planned check-in reopens the habit repair completed', async () => {
  const last = await createTask({ title: 'Swim', recurrence: 'every day until 2026-10-12', due: { date: today } })
  await updateTask(last, { habit: true })
  await planOnDays('goal', { kind: 'habit', id: last }, [today], opts)
  const todayId = occurrenceId(last, today)
  const failed = (await setPlannedDay(todayId, 'failed', { today, now: 1000 }))!
  const { planRepair } = await import('./seriesPlan')
  await mutateMany(planRepair((await db.tasks.get(last))!, await db.tasks.toArray(), today, Date.now() + 1000))
  expect((await db.tasks.get(last))!.completed_at).not.toBeNull()
  await undoBatch(failed.entry!.id, { today })
  expect((await db.tasks.get(todayId))!.completed_at).toBeNull()
  expect((await db.tasks.get(last))!.completed_at).toBeNull()
})

// PR 192 review: Done on the last planned check-in of an `every day for 1 time` habit lets repair
// complete it; changing that day to Skipped or Failed frees the repetition, so the habit reopens.
it('Skipped or Failed after Done on the only repetition reopens the habit repair completed', async () => {
  for (const choice of ['skipped', 'failed'] as const) {
    const once = await createTask({ title: `Once ${choice}`, recurrence: 'every day for 1 time', due: { date: today } })
    await updateTask(once, { habit: true })
    await planOnDays('goal', { kind: 'habit', id: once }, [today], opts)
    const id = occurrenceId(once, today)
    await setPlannedDay(id, 'done', { today, now: 1000 })
    const { planRepair } = await import('./seriesPlan')
    await mutateMany(planRepair((await db.tasks.get(once))!, await db.tasks.toArray(), today, 1001))
    expect((await db.tasks.get(once))!.completed_at).not.toBeNull()
    await setPlannedDay(id, choice, { today, now: 2000 })
    expect((await db.tasks.get(once))!.completed_at).toBeNull()
  }
})

// PR 192 review: Undo of Done on a habit's last planned check-in reopens the habit repair completed.
it('Undo of Done on the last planned check-in reopens the habit repair completed', async () => {
  const last = await createTask({ title: 'Swim', recurrence: 'every day until 2026-10-12', due: { date: today } })
  await updateTask(last, { habit: true })
  await planOnDays('goal', { kind: 'habit', id: last }, [today], opts)
  const done = (await setPlannedDay(occurrenceId(last, today), 'done', { today, now: Date.now() }))!
  const { planRepair } = await import('./seriesPlan')
  await mutateMany(planRepair((await db.tasks.get(last))!, await db.tasks.toArray(), today, Date.now() + 1000))
  expect((await db.tasks.get(last))!.completed_at).not.toBeNull()
  await undoBatch(done.entry!.id, { today })
  expect((await db.tasks.get(last))!.completed_at).toBeNull()
})

// PR 192 review: Skipped, then Done on the only repetition of an `every day for 1 time` habit
// lets repair complete it; Undo of the Done restores Skipped, which frees the repetition again.
it('Undo of Done after Skipped on the only repetition reopens the habit repair completed', async () => {
  const once = await createTask({ title: 'Once', recurrence: 'every day for 1 time', due: { date: today } })
  await updateTask(once, { habit: true })
  await planOnDays('goal', { kind: 'habit', id: once }, [today], opts)
  const id = occurrenceId(once, today)
  await setPlannedDay(id, 'skipped', { today, now: Date.now() })
  const done = (await setPlannedDay(id, 'done', { today, now: Date.now() + 10 }))!
  const { planRepair } = await import('./seriesPlan')
  await mutateMany(planRepair((await db.tasks.get(once))!, await db.tasks.toArray(), today, Date.now() + 1000))
  expect((await db.tasks.get(once))!.completed_at).not.toBeNull()
  await undoBatch(done.entry!.id, { today })
  expect((await db.tasks.get(id))!.skipped).toBe(true)
  expect((await db.tasks.get(once))!.completed_at).toBeNull()
})

// PR 193 review: a habit ended by hand before the undone change stays ended: Undo of Done after
// Skipped on a `for 1 time` habit reopens it only when repair ended it after that Done.
it('Undo of Done after Skipped leaves a habit ended by hand before it ended', async () => {
  const once = await createTask({ title: 'Once', recurrence: 'every day for 1 time', due: { date: today } })
  await updateTask(once, { habit: true })
  await planOnDays('goal', { kind: 'habit', id: once }, [today], opts)
  const id = occurrenceId(once, today)
  await setPlannedDay(id, 'skipped', { today, now: Date.now() })
  await db.tasks.update(once, { completed_at: Date.now() + 5 })
  const done = (await setPlannedDay(id, 'done', { today, now: Date.now() + 10 }))!
  // The Done batch comes after the habit was ended by hand.
  await db.assistantUndo.update(done.entry!.id, { created_at: Date.now() + 1000 })
  await undoBatch(done.entry!.id, { today })
  expect((await db.tasks.get(id))!.skipped).toBe(true)
  expect((await db.tasks.get(once))!.completed_at).not.toBeNull()
})

// PR 192/193 review: Check in after Failed on today's planned check-in also answers an older
// entry moved onto today, as every other check-in does, in the same step.
it('Check in after Failed on today\'s planned check-in removes an older entry moved onto today', async () => {
  const daily = await createTask({ title: 'Walk', recurrence: 'every day', due: { date: today } })
  await updateTask(daily, { habit: true })
  const series = (await db.tasks.get(daily))!
  const yesterday = '2026-10-11'
  const movedId = occurrenceId(daily, yesterday)
  await db.tasks.put({ ...series, id: movedId, series_id: daily, occurrence_date: yesterday, due: { date: today }, habit: false, recurrence: null, completed_at: null })
  await planOnDays('goal', { kind: 'habit', id: daily }, [today], opts)
  const todayId = occurrenceId(daily, today)
  await setPlannedDay(todayId, 'failed', { today, now: 1000 })
  const { checkIn } = await import('./habitActions')
  const r = await checkIn(daily, false, { today, now: 2000 })
  expect(r?.recordId).toBe(todayId)
  expect((await db.tasks.get(movedId))!.deleted_at).toBe(2000)
  // One step: Undo brings the moved entry back with today's Failed.
  await undoBatch(r!.entry!.id, { today })
  expect((await db.tasks.get(movedId))!.deleted_at).toBeFalsy()
})

// PR 193 review: an Undo that reopens no check-in (a note edit) leaves a habit ended since as it is.
it('Undo of a note edit on an open planned check-in leaves a habit ended since ended', async () => {
  const last = await createTask({ title: 'Swim', recurrence: 'every day until 2026-10-12', due: { date: today } })
  await updateTask(last, { habit: true })
  await planOnDays('goal', { kind: 'habit', id: last }, [today], opts)
  const id = occurrenceId(last, today)
  const { applyBatch } = await import('./undo')
  const { toProposed } = await import('./bulk')
  const note = (await applyBatch(await toProposed([{ entity: 'task', entityId: id, patch: { notes: 'Pool at 7' } }]), { source: 'action', label: 'Note' }))!
  const ended = Date.now() + 5000
  await updateTask(last, { completed_at: ended })
  await undoBatch(note.id, { today })
  expect((await db.tasks.get(last))!.completed_at).toBe(ended)
})
