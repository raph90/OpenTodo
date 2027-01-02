// Placing a habit from its card (OpenSpec change today-habit-deck, tasks 1.1 to 1.4), on the data layer.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from './db'
import { checkIn, createHabit, everyDayAt, skipToday } from './habitActions'
import { checkInInstance, placeHabit } from './habitInstanceActions'
import { dayInstances, instanceId, movedTimes, placeCount, placedTimes, placementsOf, placementsToday } from './habitInstances'
import { habitTimesOf, instanceReminderId } from './habitTimes'
import { entryPart, habitEntries } from './dayTimeline'
import { createTask, getDeviceId, resetDeviceId, updateTask } from './ops'
import { undoBatch } from './undo'
import type { Task } from './types'

let n = 0
beforeEach(async () => {
  useDatabase(`habit-place-${Date.now()}-${n++}`)
  resetDeviceId()
  await getDeviceId()
})

const TODAY = '2026-11-25'
const TOMORROW = '2026-11-26'
const NOW = Date.UTC(2026, 10, 25, 7)
const o = { today: TODAY, now: NOW }

async function habit(title: string, extra: Partial<Task> = {}, time?: string): Promise<string> {
  const id = await createTask({ title, due: { date: TODAY, ...(time ? { time } : {}) }, recurrence: 'every day' })
  await updateTask(id, { habit: true, ...extra })
  return id
}
const row = async (id: string) => (await db.tasks.get(id))!
const records = () => db.habitInstances.toArray()
async function count(id: string, today = TODAY) {
  const task = await row(id)
  const reminders = await db.reminders.where('task_id').equals(id).toArray()
  return placeCount(task, habitTimesOf(task, reminders), await records(), today)
}

describe('a placed habit sits in the part of its placed time (habit-place-part)', () => {
  it('an evening habit with a time, placed at 09:00, lists in the morning, or the day without parts, not This Evening', async () => {
    const id = await habit('Check your finances', { evening: true, habit_target: 3, habit_period: 'week' }, '19:00')
    const r = await placeHabit(id, '09:00', o)
    expect(r?.from).toBe('19:00')
    const moved = movedTimes(await records(), TODAY)
    const [entry] = habitEntries([await row(id)], new Set(), { moved, timesOf: () => [], doneOf: () => 0 })
    expect(entry.time).toBe('09:00')
    expect(entryPart(entry, true)).toBe('morning')
    expect(entryPart(entry, false)).toBe('none')
    // Tomorrow it is back at its own time, in the evening.
    const [later] = habitEntries([await row(id)], new Set(), { moved: movedTimes(await records(), TOMORROW), timesOf: () => [], doneOf: () => 0 })
    expect(entryPart(later, false)).toBe('evening')
  })

  it('placed at the time it already had, it still sits by that time, not its own part', async () => {
    const id = await habit('Check your finances', { evening: true }, '19:00')
    const plain = habitEntries([await row(id)], new Set(), { moved: movedTimes(await records(), TODAY), placed: placedTimes(await records(), TODAY), timesOf: () => [], doneOf: () => 0 })
    expect(entryPart(plain[0], false)).toBe('evening')
    expect((await placeHabit(id, '19:00', o))?.from).toBe('19:00')
    const [entry] = habitEntries([await row(id)], new Set(), { moved: movedTimes(await records(), TODAY), placed: placedTimes(await records(), TODAY), timesOf: () => [], doneOf: () => 0 })
    expect(entry.time).toBe('19:00')
    expect(entryPart(entry, false)).toBe('none')
  })

  it('a placement of an instance or of one of several times counts even at its own time', async () => {
    const id = await habit('Vitamins', { evening: true }, '19:00')
    const placed = (_: string, at: string) => at === '21:00'
    const viaTimes = habitEntries([await row(id)], new Set(), { moved: (_, at) => at, placed, timesOf: () => ['19:00', '21:00'], doneOf: () => 0 })
    expect(viaTimes.map((e) => entryPart(e, false))).toEqual(['evening', 'none'])
    const viaPending = habitEntries([await row(id)], new Set(), { placed, timesOf: () => [], doneOf: () => 0, pendingOf: () => [{ time: '19:00', at: '19:00' }, { time: '21:00', at: '21:00' }] })
    expect(viaPending.map((e) => entryPart(e, false))).toEqual(['evening', 'none'])
  })

  it('a habit with several times keeps its part for an unmoved time and leaves it for a moved one', async () => {
    const id = await habit('Vitamins', { evening: true }, '19:00')
    const times = ['19:00', '21:00']
    const moved = (_: string, at: string) => (at === '19:00' ? '09:00' : at)
    const entries = habitEntries([await row(id)], new Set(), { moved, timesOf: () => times, doneOf: () => 0 })
    expect(entries.map((e) => [e.time, entryPart(e, false)])).toEqual([['09:00', 'none'], ['21:00', 'evening']])
  })
})

describe('placing a habit with three times (1.1, 1.3)', () => {
  it('moves the next unplaced instance each time, counting down to none', async () => {
    const id = await habit('Vitamins', { habit_times: ['08:00', '13:00', '20:00'] }, '08:00')
    expect(await count(id)).toBe(3)
    const a = await placeHabit(id, '09:30', o)
    expect(a?.from).toBe('08:00')
    expect(await count(id)).toBe(2)
    expect((await placeHabit(id, '14:00', o))?.from).toBe('13:00')
    expect((await placeHabit(id, '21:00', o))?.from).toBe('20:00')
    expect(await count(id)).toBe(0)
    expect(await placeHabit(id, '22:00', o)).toBeNull()
    const list = dayInstances(id, TODAY, ['08:00', '13:00', '20:00'], await records())
    expect(list.map((i) => i.at)).toEqual(['09:30', '14:00', '21:00'])
    expect(dayInstances(id, TOMORROW, ['08:00', '13:00', '20:00'], await records()).map((i) => i.at)).toEqual(['08:00', '13:00', '20:00'])
  })

  it('skips an instance already done, and Undo restores the move and the count', async () => {
    const id = await habit('Vitamins', { habit_times: ['08:00', '13:00', '20:00'] }, '08:00')
    await checkInInstance(id, '08:00', false, o)
    expect(await count(id)).toBe(2)
    const r = await placeHabit(id, '15:00', o)
    expect(r?.from).toBe('13:00')
    await undoBatch(r!.entry.id)
    expect(await count(id)).toBe(2)
    expect(dayInstances(id, TODAY, ['08:00', '13:00', '20:00'], await records()).find((i) => i.time === '13:00')?.at).toBe('13:00')
  })
})

describe('placing other habits (1.1, 1.2, 1.3)', () => {
  it('a one-time habit moves today only, once', async () => {
    const id = await habit('Read', {}, '08:00')
    expect(await count(id)).toBe(1)
    expect((await placeHabit(id, '16:30', o))?.from).toBe('08:00')
    expect(await count(id)).toBe(0)
    expect(movedTimes(await records(), TODAY)(id, '08:00')).toBe('16:30')
  })

  it('an untimed habit gets the time for today only, without a reminder', async () => {
    const id = await habit('Journal')
    expect(await count(id)).toBe(1)
    const r = await placeHabit(id, '21:00', o)
    expect(r?.from).toBe('')
    expect(await count(id)).toBe(0)
    expect(await db.reminders.where('task_id').equals(id).count()).toBe(0)
    const moved = movedTimes(await records(), TODAY)
    const entries = habitEntries([await row(id)], new Set(), { moved, timesOf: () => [], doneOf: () => 0 })
    expect(entries.map((e) => e.kind === 'habit' && e.time)).toEqual(['21:00'])
    const tomorrow = movedTimes(await records(), TOMORROW)
    expect(habitEntries([await row(id)], new Set(), { moved: tomorrow, timesOf: () => [], doneOf: () => 0 })).toEqual([])
    await undoBatch(r!.entry.id)
    expect(await count(id)).toBe(1)
  })

  it('an untimed habit placed today moves again from its block, still today only', async () => {
    const id = await habit('Journal')
    await placeHabit(id, '21:00', o)
    const again = await placeHabit(id, '19:30', o)
    expect(again?.from).toBe('')
    expect(movedTimes(await records(), TODAY)(id, '')).toBe('19:30')
    expect((await row(id)).due?.time).toBeUndefined()
    await undoBatch(again!.entry.id)
    expect(movedTimes(await records(), TODAY)(id, '')).toBe('21:00')
  })

  it('nothing is left once the day is kept or skipped', async () => {
    const kept = await habit('Read', {}, '08:00')
    await checkIn(kept, false, o)
    expect(await count(kept)).toBe(0)
    expect(await placeHabit(kept, '10:00', o)).toBeNull()
    const skipped = await habit('Run')
    await skipToday(skipped, o)
    expect(await count(skipped)).toBe(0)
  })

  it('a viewer cannot place', async () => {
    const id = await habit('Read', { project_id: 'p1' }, '08:00')
    await db.memberships.put({ projectId: 'p1', role: 'viewer', ownerId: 'other', members: [] })
    expect(await placeHabit(id, '10:00', o)).toBeNull()
  })
})

describe('review fixes', () => {
  it('placing at its own time records it, so the next drag takes the next time', async () => {
    const id = await habit('Vitamins', { habit_times: ['09:00', '13:00'] }, '09:00')
    const r = await placeHabit(id, '09:00', o)
    expect(r?.from).toBe('09:00')
    expect(await count(id)).toBe(1)
    expect((await placeHabit(id, '14:00', o))?.from).toBe('13:00')
  })

  it('placing a reminding habit at its own time gives that instance its one-off reminder', async () => {
    const made = await createHabit({ title: 'Vitamins', rule: 'every day', tiny: '', anchor: '', part: null, times: ['09:00', '13:00'] })
    const id = made!.id
    await updateTask(id, { due: { date: TODAY, time: '09:00' } })
    expect((await db.reminders.where('task_id').equals(id).toArray()).filter((r) => !r.deleted_at).length).toBeGreaterThan(0)
    await placeHabit(id, '09:00', o)
    const own = await db.reminders.get(instanceReminderId(instanceId(id, TODAY, '09:00')))
    expect(own && !own.deleted_at).toBe(true)
  })

  it('a habit standing on a missed day is still placed today, its past day untouched', async () => {
    const id = await createTask({ title: 'Read', due: { date: '2026-11-24', time: '08:00' }, recurrence: 'every day' })
    await updateTask(id, { habit: true })
    expect(await count(id)).toBe(1)
    const r = await placeHabit(id, '10:00', o)
    expect(r?.from).toBe('08:00')
    expect(movedTimes(await records(), TODAY)(id, '08:00')).toBe('10:00')
    expect((await row(id)).due).toEqual({ date: '2026-11-24', time: '08:00' })
  })

  it('an untimed Morning habit placed at 16:30 sits in the Afternoon today', async () => {
    const id = await habit('Journal', { day_part: 'morning' })
    await placeHabit(id, '16:30', o)
    const moved = movedTimes(await records(), TODAY)
    const [entry] = habitEntries([await row(id)], new Set(), { moved, timesOf: () => [], doneOf: () => 0 })
    expect(entryPart(entry, true)).toBe('afternoon')
    expect((await row(id)).day_part).toBe('morning')
  })
})

describe('Every day at… (1.4)', () => {
  it('replaces the placed time in the habit\'s times, and Undo restores it', async () => {
    const id = await habit('Vitamins', { habit_times: ['08:00', '13:00', '20:00'] }, '08:00')
    await placeHabit(id, '09:30', o)
    const r = await everyDayAt(id, '08:00', '09:30', TODAY, NOW + 1)
    expect((await row(id)).habit_times).toEqual(['09:30', '13:00', '20:00'])
    expect((await row(id)).due?.time).toBe('09:30')
    expect(dayInstances(id, TOMORROW, (await row(id)).habit_times!, await records()).map((i) => i.at)).toEqual(['09:30', '13:00', '20:00'])
    expect(dayInstances(id, TODAY, (await row(id)).habit_times!, await records()).map((i) => i.at)).toEqual(['09:30', '13:00', '20:00'])
    await undoBatch(r!.entry.id)
    expect((await row(id)).habit_times).toEqual(['08:00', '13:00', '20:00'])
  })

  it('gives an untimed habit its time', async () => {
    const id = await habit('Journal')
    await placeHabit(id, '21:00', o)
    await everyDayAt(id, '', '21:00', TODAY, NOW + 1)
    expect((await row(id)).due?.time).toBe('21:00')
  })
})

describe('an amount habit placed several times a day (calendar-habit-placements)', () => {
  it('counts its placements from its goal and step, at most 12, and 1 for any other untimed habit', () => {
    expect(placementsOf({ habit_amount: 3, habit_step: 1 }, [])).toBe(3)
    expect(placementsOf({ habit_amount: 2000, habit_step: 250 }, [])).toBe(8)
    expect(placementsOf({ habit_amount: 2.5, habit_step: 1 }, [])).toBe(3)
    expect(placementsOf({ habit_amount: 100, habit_step: 1 }, [])).toBe(12)
    expect(placementsOf({ habit_amount: 0 }, [])).toBe(1)
    expect(placementsOf({ habit_amount: 3, habit_step: 1, habit_mode: 'avoid' }, [])).toBe(1)
  })

  it('Drink water places three times, each its own record, counting down to none', async () => {
    const id = await habit('Drink water', { habit_amount: 3, habit_step: 1, habit_unit: 'glasses' })
    expect(await count(id)).toBe(3)
    expect((await placeHabit(id, '09:00', o))?.from).toBe('')
    expect((await placeHabit(id, '13:00', o))?.from).toBe('#2')
    expect(await count(id)).toBe(1)
    expect((await placeHabit(id, '17:00', o))?.from).toBe('#3')
    expect(await count(id)).toBe(0)
    expect(await placeHabit(id, '20:00', o)).toBeNull()
    expect(placementsToday(id, await records(), TODAY, 3).map((p) => [p.key, p.record.moved_to])).toEqual([['', '09:00'], ['#2', '13:00'], ['#3', '17:00']])
  })

  it('a placed block moves on its own, and Undo takes back that one placement', async () => {
    const id = await habit('Drink water', { habit_amount: 3, habit_step: 1 })
    await placeHabit(id, '09:00', o)
    await placeHabit(id, '13:00', o)
    const moved = await placeHabit(id, '14:00', { ...o, key: '#2' })
    expect(moved?.from).toBe('#2')
    expect(placementsToday(id, await records(), TODAY, 3).map((p) => p.record.moved_to)).toEqual(['09:00', '14:00'])
    await undoBatch(moved!.entry.id)
    expect(placementsToday(id, await records(), TODAY, 3).map((p) => p.record.moved_to)).toEqual(['09:00', '13:00'])
    expect(await count(id)).toBe(1)
  })

  it('a habit placed once a day still moves again from its block', async () => {
    const id = await habit('Journal')
    await placeHabit(id, '09:00', o)
    expect((await placeHabit(id, '10:00', o))?.from).toBe('')
    expect(placementsToday(id, await records(), TODAY, 1).map((p) => p.record.moved_to)).toEqual(['10:00'])
  })

  it('two placements at once take two keys, not the same one (PR 222 review)', async () => {
    const id = await habit('Drink water', { habit_amount: 3, habit_step: 1 })
    const [a, b] = await Promise.all([placeHabit(id, '09:00', o), placeHabit(id, '13:00', o)])
    expect([a?.from, b?.from]).toEqual(['', '#2'])
    expect(placementsToday(id, await records(), TODAY, 3).map((p) => p.record.moved_to)).toEqual(['09:00', '13:00'])
  })

  it('an amount habit with set times places once, by its times (PR 222 review)', () => {
    expect(placementsOf({ habit_amount: 3, habit_step: 1, habit_mode: '' }, ['09:00'])).toBe(1)
    expect(placementsOf({ habit_amount: 3, habit_step: 1, habit_mode: '' }, [])).toBe(3)
  })

  it('placements hold a Web Lock across tabs where the browser has them (PR 222 review)', async () => {
    const id = await habit('Drink water', { habit_amount: 3, habit_step: 1 })
    const names: string[] = []
    vi.stubGlobal('navigator', { ...navigator, locks: { request: (name: string, fn: () => Promise<unknown>) => { names.push(name); return fn() } } })
    try {
      await placeHabit(id, '09:00', o)
    } finally { vi.unstubAllGlobals() }
    expect(names).toEqual(['opentodo-habit-place'])
  })
})
