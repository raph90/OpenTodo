// Habits on the data layer (OpenSpec change habits-home): the Habits switch, the
// tiny version, editing past days, graduation and making a habit, each as the ops
// the device writes and how two devices converge.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addDaysISO, localDate, refreshViewerZone } from './dates'
import { platform } from './platform'
import { habitTodayMark } from './projectHabits'
import { dayProgress } from './habitDay'
import { stripHabits } from '../app/habits/TodayStrip'
import { checkInInstance, moveInstance } from './habitInstanceActions'
import { instanceId } from './habitInstances'
import { instanceReminderId, planTimesReminders } from './habitTimes'
import { db, useDatabase } from './db'
import { runFilter } from './filter/evaluate'
import { changeAmount, checkIn, createHabit, graduate, makeHabit, planGraduate, planMakeHabit, resume, setPastDay, uncheckToday, type HabitInput, dayChoiceExtras, reopenDayExtras } from './habitActions'
import { planLog, planPastDay } from './habitLog'
import { checkStateOf } from '../app/habits/HabitRow'
import { targetThread } from './habitTargets'
import { editableDay, habitDays, habitsChoice, habitsEnabled, habitStats, isGraduated, keptDays, monthGrid, recordsByDate } from './habits'
import { occurrenceId } from './ids'
import { lineageRows } from './lineageRows'
import { occurrencesInRange } from './occurrences'
import { applyOps, completeTask, createTask, getDeviceId, mutateMany, resetDeviceId, updateTask } from './ops'
import { planCompletion } from './recurring'
import { parseRule } from './recurrence'
import { withoutArchived, todayList } from './dayLists'
import { undoBatch } from './undo'
import { completeUndoable } from './undoActions'
import type { Op, Task } from './types'

let n = 0
const run = () => `${Date.now()}-${n++}`

async function use(name: string) {
  useDatabase(name)
  resetDeviceId()
  await getDeviceId()
}

async function outbox(): Promise<Op[]> {
  return (await db.outbox.toArray()).map(({ local: _local, ...op }) => op as Op)
}

async function syncAll(names: string[]) {
  const all: Op[] = []
  for (const name of names) {
    await use(name)
    all.push(...(await outbox()))
  }
  for (const name of names) {
    await use(name)
    await applyOps(all)
  }
}

async function habit(title: string, rule: string, due: string): Promise<string> {
  const id = await createTask({ title, due: { date: due }, recurrence: rule })
  await updateTask(id, { habit: true })
  return id
}

const input = (over: Partial<HabitInput> = {}): HabitInput => ({ title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null, ...over })

beforeEach(async () => {
  await use(`habit-actions-${run()}`)
})

describe('habit history start', () => {
  it('creates and converts without moving due dates or adding check-ins', async () => {
    const historyStart = '2020-10-10'
    const made = await createHabit(input({ historyStart, remindAt: '09:00' }))
    expect((await db.tasks.get(made!.id))?.habit_start_date).toBe(historyStart)
    const reminders = await db.reminders.toArray()
    expect(reminders).toHaveLength(1)
    await makeHabit(made!.id, input({ historyStart: null }))
    expect(await db.reminders.toArray()).toEqual(reminders)
    const id = await createTask({ title: 'Read', due: { date: '2026-10-12' } })
    await makeHabit(id, input({ historyStart }), '2026-10-12')
    expect(await db.tasks.get(id)).toMatchObject({ habit_start_date: historyStart, due: { date: '2026-10-12' } })
    expect(await db.tasks.where('series_id').equals(id).count()).toBe(0)
  })

  it('edits a resumed habit on its root, with one Undo', async () => {
    const root = await habit('Read', 'every day', '2026-10-10')
    await graduate(root, 9000, '2026-10-10')
    await resume(root, 10000, '2026-10-12')
    const piece = (await db.tasks.where('split_from.series').equals(root).first())!
    const result = await makeHabit(piece.id, input({ historyStart: '2026-10-08' }), '2026-10-12')
    expect((await db.tasks.get(root))?.habit_start_date).toBe('2026-10-08')
    expect((await db.tasks.get(piece.id))?.due).toEqual(piece.due)
    await undoBatch(result!.entry.id)
    expect((await db.tasks.get(root))?.habit_start_date).toBeFalsy()
  })
})

describe('the Habits switch (task 1.3)', () => {
  it('reads not decided, on, off and an unknown value', () => {
    expect(habitsChoice({ habits: '' })).toBe('undecided')
    expect(habitsChoice({ habits: 'on' })).toBe('on')
    expect(habitsChoice({ habits: 'off' })).toBe('off')
    expect(habitsChoice({ habits: 'weekly' })).toBe('undecided')
    expect(habitsChoice(undefined)).toBe('undecided')
  })

  it('is on while not decided with an open habit, without a write', () => {
    expect(habitsEnabled({ habits: '' }, false)).toBe(false)
    expect(habitsEnabled({ habits: '' }, true)).toBe(true)
    expect(habitsEnabled({ habits: 'on' }, false)).toBe(true)
    expect(habitsEnabled({ habits: 'off' }, true)).toBe(false)
    expect(habitsEnabled({ habits: 'weekly' }, true)).toBe(true)
  })
})

describe('tiny (tasks 1.2, 7.1)', () => {
  it('a completion record of a habit is not tiny, whatever the series holds', () => {
    const series = { id: 's', title: 'Read', description: '', project_id: null, parent_id: null, priority: 4, due: { date: '2026-10-14' }, labels: [], position: 0,
      created_at: 1, completed_at: null, deleted_at: null, estimate_minutes: null, recurrence: 'every day', series_id: null, assignee_id: null, section_id: null,
      ical_extra: null, _clock: {}, habit: true, tiny: true } as unknown as Task
    const rule = parseRule('every day')
    if (!rule.ok) throw new Error('rule')
    const plan = planCompletion(series, rule.rule, [series], 5, '2026-10-14')
    expect(plan.kind).toBe('roll')
    if (plan.kind === 'roll') expect(plan.changes[0].patch.tiny).toBe(false)
  })

  it('preserves a tiny check-in on the final day for daily ratings', async () => {
    const today = '2026-10-14'
    const id = await habit('Read', 'every day until 2026-10-14', today)
    const series = (await db.tasks.get(id))!
    expect(planLog(series, [], today, 'tiny', '', 100, today)).toMatchObject([{ patch: { tiny: true } }])
    await checkIn(id, true, { today })
    expect(await db.tasks.get(id)).toMatchObject({ tiny: true, completed_at: expect.any(Number) })
  })

  it('logging the tiny version completes the occurrence with tiny true, counts as done and lists in Completed', async () => {
    const id = await habit('Read', 'every day', '2026-10-14')
    await checkIn(id, true, { today: '2026-10-14' })
    const rec = (await db.tasks.get(occurrenceId(id, '2026-10-14')))!
    expect(rec).toMatchObject({ tiny: true, skipped: false })
    expect(rec.completed_at).not.toBeNull()
    const series = (await db.tasks.get(id))!
    expect(series.due?.date).toBe('2026-10-15')
    const rows = await lineageRows(id)
    expect(habitStats(series, rows, '2026-10-15')).toMatchObject({ current: 1, kept: 1, keptOf: 1 })
    expect(monthGrid(series, rows, 2026, 10, '2026-10-15')[13].state).toBe('tiny')
    const r = runFilter('completed', await db.tasks.toArray(), { today: '2026-10-15', labels: [], projects: [] })
    expect(r.ok && r.tasks.map((x) => x.id)).toEqual([occurrenceId(id, '2026-10-14')])
  })

  it('Tiny on one device, full on another: one done record, tiny as last written', async () => {
    const a = `a-${run()}`
    const b = `b-${run()}`
    await use(a)
    const id = await habit('Read', 'every day', '2026-10-14')
    await syncAll([a, b])
    await use(a)
    await checkIn(id, true, { now: 1000, today: '2026-10-14' })
    await use(b)
    await checkIn(id, false, { now: 2000, today: '2026-10-14' })
    await syncAll([a, b])
    for (const name of [a, b]) {
      await use(name)
      const recs = (await db.tasks.toArray()).filter((x) => x.series_id === id && !x.deleted_at)
      expect(recs).toHaveLength(1)
      expect(recs[0].completed_at).not.toBeNull()
    }
    await use(a)
    const one = (await db.tasks.get(occurrenceId(id, '2026-10-14')))!.tiny
    await use(b)
    expect((await db.tasks.get(occurrenceId(id, '2026-10-14')))!.tiny).toBe(one)
  })
})

describe('editing past days (tasks 8.1, 8.2)', () => {
  async function readWithGap(): Promise<string> {
    const id = await habit('Read', 'every day', '2026-10-10')
    for (const d of ['2026-10-10', '2026-10-11']) await completeTask(id, { today: d })
    // The 12th was forgotten; the series caught up and is due today, the 13th.
    await updateTask(id, { due: { date: '2026-10-13' } })
    return id
  }

  it('Fill in a forgotten day: done without moving the series, counted, one Undo clears it', async () => {
    const id = await readWithGap()
    const rowsBefore = await lineageRows(id)
    const series = (await db.tasks.get(id))!
    expect(monthGrid(series, rowsBefore, 2026, 10, '2026-10-13')[11].state).toBe('missed')
    const r = await setPastDay(id, '2026-10-12', 'done', 5000, '2026-10-13')
    expect(r?.entry).toBeTruthy()
    const after = await lineageRows(id)
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-10-13')
    expect(monthGrid(series, after, 2026, 10, '2026-10-13')[11].state).toBe('done')
    expect(habitStats(series, after, '2026-10-13')).toMatchObject({ current: 3, kept: 3 })
    await undoBatch(r!.entry.id)
    expect(monthGrid(series, await lineageRows(id), 2026, 10, '2026-10-13')[11].state).toBe('missed')
  })

  it('Clear a wrong tick: the day reads missed, leaves Completed, and the record is a tombstone', async () => {
    const id = await readWithGap()
    const rec = occurrenceId(id, '2026-10-11')
    await setPastDay(id, '2026-10-11', 'clear', 6000, '2026-10-13')
    expect((await db.tasks.get(rec))!.deleted_at).toBe(6000)
    const series = (await db.tasks.get(id))!
    expect(monthGrid(series, await lineageRows(id), 2026, 10, '2026-10-13')[10].state).toBe('missed')
    const done = runFilter('completed', (await db.tasks.toArray()).filter((x) => !x.deleted_at), { today: '2026-10-13', labels: [], projects: [] })
    expect(done.ok && done.tasks.map((x) => x.id)).not.toContain(rec)
  })

  it('Edited on two devices: one record in the state written last', async () => {
    const a = `a-${run()}`
    const b = `b-${run()}`
    await use(a)
    const id = await readWithGap()
    await syncAll([a, b])
    await use(a)
    await setPastDay(id, '2026-10-12', 'done', 1000, '2026-10-13')
    await use(b)
    await setPastDay(id, '2026-10-12', 'skipped', 2000, '2026-10-13')
    await syncAll([a, b])
    const states: string[] = []
    for (const name of [a, b]) {
      await use(name)
      const recs = (await db.tasks.toArray()).filter((x) => x.series_id === id && x.occurrence_date === '2026-10-12' && !x.deleted_at)
      expect(recs).toHaveLength(1)
      states.push(recs[0].skipped ? 'skipped' : 'done')
    }
    expect(states[0]).toBe(states[1])
  })

  it('refuses to clear a day with no record', async () => {
    const id = await readWithGap()
    const series = (await db.tasks.get(id))!
    expect(planPastDay(series, await lineageRows(id), '2026-10-12', 'clear', 1, '2026-10-13')).toBeNull()
  })
})

describe('graduation (tasks 9.1, 9.2)', () => {
  it('Floss has stuck: out of every list, projections and reminders, kept for its days', async () => {
    const id = await habit('Floss', 'every day', '2026-10-01')
    for (let d = 1; d <= 13; d++) await completeTask(id, { today: `2026-10-${String(d).padStart(2, '0')}` })
    await graduate(id, 9000, '2026-10-14')
    const series = (await db.tasks.get(id))!
    expect(isGraduated(series)).toBe(true)
    expect(series.recurrence).toBe('every day until 2026-10-13')
    expect(keptDays(series, await lineageRows(id))).toBe(13)
    const all = await db.tasks.toArray()
    expect(todayList(withoutArchived(all, []), '2026-10-20').map((x) => x.id)).not.toContain(id)
    expect(occurrencesInRange(series, all, '2026-10-14', '2026-10-14', '2026-11-30').projections).toEqual([])
    expect(series.completed_at).toBeNull()
  })

  it('Resume after a month: due today, the gap unscheduled, the history kept', async () => {
    const id = await habit('Floss', 'every day', '2026-10-01')
    for (let d = 1; d <= 13; d++) await completeTask(id, { today: `2026-10-${String(d).padStart(2, '0')}` })
    await graduate(id, 9000, '2026-10-14')
    await resume(id, 10000, '2026-11-13')
    const pieces = (await db.tasks.toArray()).filter((x) => x.split_from?.series === id)
    expect(pieces).toHaveLength(1)
    const piece = pieces[0]
    expect(piece).toMatchObject({ habit: true, habit_graduated_at: null, due: { date: '2026-11-13' }, recurrence: 'every day' })
    const rows = await lineageRows(piece.id)
    const oct = monthGrid(piece, rows, 2026, 10, '2026-11-13')
    expect(oct.slice(0, 13).every((c) => c.state === 'done')).toBe(true)
    expect(oct.slice(13).every((c) => c.state === 'blank')).toBe(true)
    expect(monthGrid(piece, rows, 2026, 11, '2026-11-13')[12].state).toBe('pending')
    expect(habitStats(piece, rows, '2026-11-13')).toMatchObject({ current: 13, atRisk: false })
  })

  it('graduating is one undoable batch and never completes the task', async () => {
    const id = await habit('Floss', 'every day', '2026-10-13')
    const plan = planGraduate((await db.tasks.get(id))!, 1, '2026-10-14')!
    expect(plan).toHaveLength(1)
    expect(Object.keys(plan[0].patch).sort()).toEqual(['habit_graduated_at', 'recurrence'])
  })
})

describe('creating habits (task 6.1)', () => {
  it('Create in one step: one task with the rule, the flag, tiny version, anchor and part', async () => {
    const r = await createHabit(input({ tiny: 'One page', anchor: 'After dinner', part: 'evening' }))
    const tk = (await db.tasks.get(r!.id))!
    expect(tk).toMatchObject({ title: 'Read', recurrence: 'every day', habit: true, habit_tiny: 'One page', habit_anchor: 'After dinner', evening: true, project_id: null })
    expect(tk.due).not.toBeNull()
  })

  it('From a one-off task: Every day and the flag in one batch', async () => {
    const id = await createTask({ title: 'Stretch' })
    const before = await db.outbox.count()
    await makeHabit(id, input({ title: 'Stretch' }), '2026-10-14')
    expect((await db.tasks.get(id))!).toMatchObject({ habit: true, recurrence: 'every day', due: { date: '2026-10-14' } })
    expect((await db.outbox.count()) - before).toBeGreaterThan(0)
  })

  it('From a completion-relative task: nothing until a calendar rule is chosen', async () => {
    const id = await createTask({ title: 'Water the plants', due: { date: '2026-10-14' }, recurrence: 'every 3 days after completion' })
    const tk = (await db.tasks.get(id))!
    expect(planMakeHabit(tk, input({ rule: tk.recurrence! }), '2026-10-14')).toBeNull()
    expect(planMakeHabit(tk, input({ rule: 'every 3 days' }), '2026-10-14')).not.toBeNull()
  })
})

describe('a target habit whose series stands past today (#2648)', () => {
  const TODAY = '2026-10-14' // a Wednesday; the week starts on Monday

  async function target(due: string): Promise<string> {
    const id = await habit('Run', 'every day', '2026-10-01')
    await updateTask(id, { habit_target: 4, habit_period: 'week', due: { date: due } })
    return id
  }

  it.each([['tomorrow', '2026-10-15'], ['next week', '2026-10-21']])('checking in with the series due %s records today, counts it and leaves the series', async (_, due) => {
    const id = await target(due)
    const before = (await db.tasks.get(id))!
    expect(checkStateOf(before, await lineageRows(id), TODAY)).toBe('due')
    const r = await checkIn(id, false, { today: TODAY })
    const rec = (await db.tasks.get(occurrenceId(id, TODAY)))!
    expect(rec.completed_at).not.toBeNull()
    expect(rec.skipped).toBe(false)
    expect(r?.recordId).toBe(rec.id)
    const series = (await db.tasks.get(id))!
    expect(series.due?.date).toBe(due)
    const rows = await lineageRows(id)
    expect(checkStateOf(series, rows, TODAY)).toBe('kept')
    expect(targetThread(series, rows, TODAY)?.count).toBe(1)
    await undoBatch(r!.entry!.id)
    const gone = await db.tasks.get(occurrenceId(id, TODAY))
    expect(!gone || !!gone.deleted_at).toBe(true)
    expect((await db.tasks.get(id))!.due?.date).toBe(due)
    expect(targetThread((await db.tasks.get(id))!, await lineageRows(id), TODAY)?.count).toBe(0)
  })

  it('the tiny version records today as tiny', async () => {
    const id = await target('2026-10-15')
    await checkIn(id, true, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, TODAY)))).toMatchObject({ tiny: true, skipped: false })
  })

  it('with the series overdue, today is recorded, not the oldest open day', async () => {
    const id = await target('2026-10-05')
    await checkIn(id, false, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, TODAY)))?.completed_at).not.toBeNull()
    expect((await db.tasks.get(occurrenceId(id, '2026-10-05')))).toBeUndefined()
    expect(targetThread((await db.tasks.get(id))!, await lineageRows(id), TODAY)?.count).toBe(1)
  })

  it.each([false, true])('records an extra Monday/Friday check-in on Thursday, not Friday (tiny: %s)', async (tiny) => {
    const thursday = '2026-10-15', friday = '2026-10-16'
    const id = await habit('Run', 'every mon, fri', friday)
    const result = await checkIn(id, tiny, { today: thursday })
    expect(result?.recordId).toBe(occurrenceId(id, thursday))
    expect(await db.tasks.get(occurrenceId(id, thursday))).toMatchObject({ tiny, completed_at: expect.any(Number) })
    expect(await db.tasks.get(occurrenceId(id, friday))).toBeUndefined()
    expect((await db.tasks.get(id))!.due?.date).toBe(friday)
    await setPastDay(id, '2026-10-12', 'done', Date.now(), thursday)
    await undoBatch(result!.entry!.id)
    expect((await db.tasks.get(occurrenceId(id, thursday)))?.deleted_at).toBeTruthy()
    expect((await db.tasks.get(occurrenceId(id, '2026-10-12')))?.completed_at).toBeTruthy()
    expect((await db.tasks.get(id))!.due?.date).toBe(friday)
  })

  it('an extra amount reaching its target records Thursday without consuming Friday', async () => {
    const id = await habit('Water', 'every mon, fri', '2026-10-16')
    await updateTask(id, { habit_amount: 1, habit_step: 1 })
    const result = await checkIn(id, false, { today: '2026-10-15' })
    expect((await db.tasks.get(occurrenceId(id, '2026-10-15')))?.completed_at).toBeTruthy()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-10-16')
    await undoBatch(result!.entry!.id)
    expect((await db.tasks.get(occurrenceId(id, '2026-10-15')))?.deleted_at).toBeTruthy()
    expect((await db.habitTallies.toArray()).filter((row) => !row.deleted_at && row.count)).toHaveLength(0)
  })
})

describe('a daily habit across midnight in the viewer’s zone', () => {
  it('checks in the due occurrence after switching to completion-relative recurrence', async () => {
    vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
    refreshViewerZone()
    const due = { date: '2026-10-15', time: '01:00', tz: 'UTC' }
    const id = await habit('Read', 'every day', due.date)
    await updateTask(id, { due, recurrence: 'every 3 days after completion' })
    const result = await checkIn(id, false, { today: '2026-10-14', now: Date.UTC(2026, 9, 15, 1) })
    expect(result?.recordId).toBe(occurrenceId(id, due.date))
    expect(await db.tasks.get(occurrenceId(id, '2026-10-14'))).toBeUndefined()
    expect((await db.tasks.get(id))?.due?.date).not.toBe(due.date)
  })

  it('does not overwrite the previous target check-in on a day skipped by the spring clock change', async () => {
    vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
    refreshViewerZone()
    const due = { date: '2026-03-08', time: '04:30', tz: 'UTC' }
    const id = await habit('Read', 'every day', due.date)
    await updateTask(id, { due, habit_target: 3, habit_period: 'week' })
    await checkIn(id, true, { today: '2026-03-07', now: 100 })
    const record = occurrenceId(id, due.date)
    expect(await db.tasks.get(record)).toMatchObject({ tiny: true, completed_at: 100 })
    await checkIn(id, false, { today: '2026-03-08', now: 200 })
    await uncheckToday(id, 300, '2026-03-08')
    expect(await db.tasks.get(record)).toMatchObject({ tiny: true, completed_at: 100, deleted_at: null })
    await setPastDay(id, due.date, 'clear', 400, '2026-03-08')
    expect((await db.tasks.get(record))?.deleted_at).toBe(400)
    expect((await db.tasks.get(id))?.due?.date).toBe('2026-03-09')
  })

  it('chooses Monday over an unscheduled Sunday when both land on Sunday in New York', async () => {
    vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
    refreshViewerZone()
    const due = { date: '2026-11-02', time: '04:30', tz: 'UTC' }
    const id = await habit('Run', 'every mon', due.date)
    await updateTask(id, { due })
    const result = await checkIn(id, false, { today: '2026-11-01' })
    expect(result?.recordId).toBe(occurrenceId(id, due.date))
    expect((await db.tasks.get(id))?.due?.date).toBe('2026-11-09')
    expect(await db.tasks.get(occurrenceId(id, '2026-11-01'))).toBeUndefined()
  })

  it('keeps a zoned record on its original viewer day after the series becomes floating', async () => {
    vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
    refreshViewerZone()
    const today = '2026-10-14'
    const date = '2026-10-15'
    const id = await habit('Run', 'every day', date)
    await updateTask(id, { due: { date, time: '01:00', tz: 'UTC' } })
    await checkIn(id, false, { today })
    await updateTask(id, { due: { date: '2026-10-16' } })
    const series = (await db.tasks.get(id))!
    const rows = await lineageRows(id)
    expect(habitTodayMark(series, rows, today)).toBe('kept')
    expect(habitTodayMark(series, rows, date)).toBeNull()
    expect(await checkIn(id, true, { today: date })).toBeNull()
    expect((await db.tasks.get(occurrenceId(id, date)))?.tiny).toBe(false)
    await uncheckToday(id, Date.now(), today)
    expect((await db.tasks.get(occurrenceId(id, date)))?.deleted_at).toBeTruthy()
  })

  it('keeps Done and its reminders on the displayed day when an open entry moved across midnight', async () => {
    vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
    refreshViewerZone()
    const now = Date.UTC(2026, 9, 14, 12)
    const day = '2026-10-14'
    const due = { date: '2026-10-15', time: '01:00', tz: 'UTC' }
    const times = ['19:00', '21:00']
    const id = await habit('Read', 'every day', due.date)
    await updateTask(id, { due, habit_times: times })
    await mutateMany(planTimesReminders(id, due, times, 0, [], now))
    const series = (await db.tasks.get(id))!
    const record = occurrenceId(id, due.date)
    const moved = { ...due, time: '12:00' }
    await db.tasks.put({ ...series, id: record, series_id: id, occurrence_date: due.date, due: moved, habit: false, recurrence: null })
    for (const today of [day, due.date]) await moveInstance(id, '21:00', '22:00', { today, now })
    const result = await setPastDay(id, due.date, 'done', now + 1, due.date)
    const reminder = (date: string) => db.reminders.get(instanceReminderId(instanceId(id, date, '21:00')))
    expect((await reminder(day))?.deleted_at).toBeTruthy()
    expect((await reminder(due.date))?.deleted_at).toBeNull()
    expect((await db.habitInstances.toArray()).filter((r) => r.outcome === 'done').map((r) => r.date)).toEqual([day, day])
    expect(habitTodayMark(series, await lineageRows(id), day)).toBe('kept')
    await undoBatch(result!.entry!.id)
    expect(await db.tasks.get(record)).toMatchObject({ due: moved, completed_at: null })
  })

  it('clears the displayed day’s instances and moved reminder, not the stored date’s', async () => {
    vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
    refreshViewerZone()
    const now = Date.UTC(2026, 9, 14, 12)
    const day = '2026-10-14'
    const due = { date: '2026-10-15', time: '01:00', tz: 'UTC' }
    const times = ['19:00', '21:00']
    const id = await habit('Read', 'every day', due.date)
    await updateTask(id, { due, habit_times: times })
    await mutateMany(planTimesReminders(id, due, times, 0, [], now))
    const reminder = (date: string) => db.reminders.get(instanceReminderId(instanceId(id, date, '21:00')))
    for (const today of [day, due.date]) {
      await checkInInstance(id, '19:00', false, { today, now })
      await moveInstance(id, '21:00', '22:00', { today, now })
      expect((await reminder(today))?.fire_at).toBeGreaterThan(now)
    }
    await checkIn(id, false, { today: day, now })
    await setPastDay(id, due.date, 'clear', now + 1, due.date)
    expect((await db.tasks.get(occurrenceId(id, due.date)))?.deleted_at).toBeTruthy()
    expect((await db.habitInstances.toArray()).filter((r) => !r.deleted_at).map((r) => r.date)).toEqual([due.date, due.date])
    expect((await reminder(day))?.deleted_at).toBeTruthy()
    expect((await reminder(due.date))?.deleted_at).toBeNull()
  })

  it('keeps the original occurrence across the New York spring clock change', async () => {
    vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
    refreshViewerZone()
    const today = '2026-03-07'
    const due = { date: '2026-03-08', time: '04:30', tz: 'UTC' }
    const id = await habit('Read', 'every day', due.date)
    await updateTask(id, { due })
    await checkIn(id, false, { today })
    const series = (await db.tasks.get(id))!
    const rows = await lineageRows(id)
    expect(series.due?.date).toBe('2026-03-09')
    expect(checkStateOf(series, rows, today)).toBe('kept')
    expect(habitTodayMark(series, rows, '2026-03-08')).toBeNull()
    await uncheckToday(id, Date.now(), today)
    expect((await db.tasks.get(id))?.due).toEqual(due)
    expect((await db.tasks.get(occurrenceId(id, due.date)))?.deleted_at).toBeTruthy()
  })

  it.each([
    { period: 'week', today: '2026-10-18' },
    { period: 'month', today: '2026-10-31' },
  ] as const)('counts a late New York check-in in this $period only', async ({ period, today }) => {
    vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
    refreshViewerZone()
    const date = addDaysISO(today, 1)
    const id = await habit('Run', 'every day', date)
    await updateTask(id, { due: { date, time: '01:00', tz: 'UTC' }, habit_target: 2, habit_period: period })
    await checkIn(id, false, { today })
    const series = (await db.tasks.get(id))!
    const rows = await lineageRows(id)
    expect(habitStats(series, rows, today)?.kept).toBe(1)
    expect(targetThread(series, rows, today)?.count).toBe(1)
    expect(targetThread(series, rows, date)?.count).toBe(0)
    expect(dayProgress([series], () => rows, today, today)).toEqual({ kept: 1, due: 1 })
    expect(stripHabits(await db.tasks.toArray(), today)[0]?.kept).toBe(true)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    refreshViewerZone()
  })

  it('does not count yesterday’s occurrence as already kept when finishing today’s instances', async () => {
    vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
    refreshViewerZone()
    const id = await habit('Read', 'every day', '2026-10-15')
    await updateTask(id, { due: { date: '2026-10-15', time: '01:00', tz: 'UTC' }, habit_times: ['19:00', '21:00'] })
    for (const today of ['2026-10-14', '2026-10-15']) {
      await checkInInstance(id, '19:00', false, { today })
      await checkInInstance(id, '21:00', false, { today })
    }
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-10-17')
  })

  it.each([
    { zone: 'Asia/Tokyo', date: '2026-12-08', time: '23:00', today: '2026-12-09' },
    { zone: 'America/New_York', date: '2026-10-15', time: '01:00', today: '2026-10-14' },
  ])('checks in the stored occurrence once and shows it kept in $zone', async ({ zone, date, time, today }) => {
    vi.spyOn(platform.timeZone, 'current').mockReturnValue(zone)
    refreshViewerZone()
    const id = await habit('Read', 'every day', date)
    const due = { date, time, tz: 'UTC' }
    await updateTask(id, { due })
    const series = (await db.tasks.get(id))!
    expect(localDate(series.due)).toBe(today)
    expect.soft(checkStateOf(series, await lineageRows(id), today)).toBe('due')
    const result = await checkIn(id, false, { today })
    expect(result?.recordId).toBe(occurrenceId(id, date))
    expect(await db.tasks.get(occurrenceId(id, date))).toMatchObject({ occurrence_date: date, due, completed_at: expect.any(Number) })
    const next = (await db.tasks.get(id))!
    expect(next.due).toEqual({ ...due, date: addDaysISO(date, 1) })
    const rows = await lineageRows(id)
    expect(checkStateOf(next, rows, today)).toBe('kept')
    expect(habitTodayMark(next, rows, today)).toBe('kept')
    expect(checkStateOf(next, rows, addDaysISO(today, 1))).toBe('due')
    await uncheckToday(id, Date.now(), today)
    expect((await db.tasks.get(id))!.due).toEqual(due)
    expect(habitTodayMark(series, await lineageRows(id), today)).toBeNull()
  })
})

it('clears moved entries only when today’s amount reaches its goal and restores them with Undo', async () => {
  const today = '2026-10-14', tomorrow = '2026-10-15'
  const id = await habit('Water', 'every day', today)
  await updateTask(id, { habit_amount: 2, habit_step: 1 })
  const series = (await db.tasks.get(id))!
  const moved = async (from: string, date: string) => {
    const record = occurrenceId(id, from)
    await db.tasks.put({ ...series, id: record, series_id: id, occurrence_date: from, due: { date }, habit: false, recurrence: null })
    return record
  }
  const due = await moved('2026-10-10', today)
  const future = await moved('2026-10-11', tomorrow)
  await changeAmount(id, { exact: 2 }, { today, date: '2026-10-13' })
  expect((await db.tasks.get(due))?.deleted_at).toBeNull()
  await checkIn(id, false, { today })
  expect((await db.tasks.get(due))?.deleted_at).toBeNull()
  const result = await checkIn(id, false, { today })
  expect((await db.tasks.get(due))?.deleted_at).toBeTruthy()
  expect((await db.tasks.get(future))?.deleted_at).toBeNull()
  expect((await db.tasks.get(id))?.due?.date).toBe(tomorrow)
  expect(await db.tasks.get(occurrenceId(id, today))).toMatchObject({ completed_at: expect.any(Number), deleted_at: null })

  await undoBatch(result!.entry!.id)
  expect(await db.tasks.get(due)).toMatchObject({ deleted_at: null, completed_at: null, due: { date: today } })
  expect((await db.tasks.get(id))?.due?.date).toBe(today)
  expect((await db.habitTallies.toArray()).find((x) => x.date === today)?.count).toBe(1)
})

describe('the days of an overdue habit', () => {
  const TODAY = '2026-12-23' // a Wednesday
  const day = async (id: string, date: string) => habitDays((await db.tasks.get(id))!, await lineageRows(id), date, date, TODAY)[0]!
  const due = async (id: string) => (await db.tasks.get(id))!.due?.date

  it('can be set from the overdue occurrence to yesterday, not today or later', async () => {
    const id = await habit('Stretch', 'every day', '2026-12-20')
    await completeTask(id, { today: '2026-12-20' }) // kept on Sunday: a habit with no record has no missed days
    // A series left on a missed day stands on today: its own day and yesterday read as missed (fork: habit-overdue-today).
    expect((await day(id, '2026-12-21')).state).toBe('missed')
    expect((await day(id, '2026-12-22')).state).toBe('missed')
    expect(editableDay(await day(id, '2026-12-21'), TODAY)).toBe(true)
    expect(editableDay(await day(id, '2026-12-22'), TODAY)).toBe(true)
    expect(editableDay(await day(id, TODAY), TODAY)).toBe(false)
    expect(editableDay(await day(id, '2026-12-24'), TODAY)).toBe(false)
  })

  it('a day after the overdue occurrence is recorded without moving the habit', async () => {
    const id = await habit('Stretch', 'every day', '2026-12-21')
    expect(await setPastDay(id, '2026-12-22', 'done', 1, TODAY)).not.toBeNull()
    expect((await day(id, '2026-12-22')).state).toBe('done')
    expect(await due(id)).toBe('2026-12-21')
  })

  it('the overdue occurrence moves the habit to its next open day, never past today', async () => {
    const id = await habit('Stretch', 'every day', '2026-12-21')
    const r = await setPastDay(id, '2026-12-21', 'done', 1, TODAY)
    expect((await day(id, '2026-12-21')).state).toBe('done')
    expect(await due(id)).toBe('2026-12-22')
    await setPastDay(id, '2026-12-22', 'tiny', 2, TODAY)
    expect((await day(id, '2026-12-22')).state).toBe('tiny')
    expect(await due(id)).toBe(TODAY)
    expect(checkStateOf((await db.tasks.get(id))!, await lineageRows(id), TODAY)).toBe('due')
    expect(habitStats((await db.tasks.get(id))!, await lineageRows(id), TODAY)?.current).toBe(2)
    // One Undo takes back the first change alone.
    await undoBatch(r!.entry!.id)
    const gone = await db.tasks.get(occurrenceId(id, '2026-12-21'))
    expect(!gone || !!gone.deleted_at).toBe(true)
  })

  it('days filled in out of order leave the habit due today', async () => {
    const id = await habit('Stretch', 'every day', '2026-12-21')
    await setPastDay(id, '2026-12-22', 'done', 1, TODAY)
    await setPastDay(id, '2026-12-21', 'skipped', 2, TODAY)
    expect((await day(id, '2026-12-21')).state).toBe('skipped')
    expect((await day(id, '2026-12-22')).state).toBe('done')
    expect(await due(id)).toBe(TODAY)
  })

  it('a habit on some weekdays moves to its next scheduled day', async () => {
    const id = await habit('Run', 'every monday, wednesday, friday', '2026-12-21')
    expect(editableDay(await day(id, '2026-12-22'), TODAY)).toBe(false) // Tuesday is not a Run day
    await setPastDay(id, '2026-12-21', 'done', 1, TODAY)
    expect(await due(id)).toBe(TODAY)
    const tue = await habit('Swim', 'every tuesday, thursday', '2026-12-15')
    await setPastDay(tue, '2026-12-15', 'done', 1, TODAY)
    expect(await due(tue)).toBe('2026-12-17')
  })
})

describe('checking in an overdue habit (#2798)', () => {
  const TODAY = '2026-10-14' // a Wednesday

  it('records today, leaves the skipped-over days unkept and moves the series past today', async () => {
    const id = await habit('Read', 'every day', '2026-10-05')
    const r = await checkIn(id, false, { today: TODAY })
    const rec = (await db.tasks.get(occurrenceId(id, TODAY)))!
    expect(rec).toMatchObject({ skipped: false, tiny: false })
    expect(rec.completed_at).not.toBeNull()
    expect(r?.recordId).toBe(rec.id)
    expect(await db.tasks.get(occurrenceId(id, '2026-10-05'))).toBeUndefined()
    const series = (await db.tasks.get(id))!
    expect(series.due?.date).toBe('2026-10-15')
    expect(checkStateOf(series, await lineageRows(id), TODAY)).toBe('kept')
    await undoBatch(r!.entry!.id)
    const gone = await db.tasks.get(occurrenceId(id, TODAY))
    expect(!gone || !!gone.deleted_at).toBe(true)
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-10-05')
  })

  it('the tiny version records today as tiny', async () => {
    const id = await habit('Read', 'every day', '2026-10-12')
    await checkIn(id, true, { today: TODAY })
    expect(await db.tasks.get(occurrenceId(id, TODAY))).toMatchObject({ tiny: true, skipped: false })
    expect(await db.tasks.get(occurrenceId(id, '2026-10-12'))).toBeUndefined()
  })

  it('an overdue check-in records today even off schedule and Undo restores the original due day', async () => {
    const id = await habit('Gym', 'every mon', '2026-10-12')
    const result = await checkIn(id, false, { today: TODAY })
    expect(await db.tasks.get(occurrenceId(id, '2026-10-12'))).toBeUndefined()
    expect((await db.tasks.get(occurrenceId(id, TODAY)))?.completed_at).toBeTruthy()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-10-19')
    await undoBatch(result!.entry!.id)
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-10-12')
    const record = await db.tasks.get(occurrenceId(id, TODAY))
    expect(!record || !!record.deleted_at).toBe(true)
  })
})

describe('completing an overdue habit as a task (#3564)', () => {
  const TODAY = '2026-12-24' // a Thursday

  it('records today, not the day it fell behind on, with one Undo', async () => {
    const id = await habit('Stretch', 'every day', '2026-12-22')
    const r = await completeUndoable(id, true, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, TODAY)))?.completed_at).not.toBeNull()
    expect(await db.tasks.get(occurrenceId(id, '2026-12-22'))).toBeUndefined()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-12-25')
    await undoBatch(r.entry!.id)
    const gone = await db.tasks.get(occurrenceId(id, TODAY))
    expect(!gone || !!gone.deleted_at).toBe(true)
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-12-22')
  })

  it('a plain repeating task still completes its late occurrence', async () => {
    const id = await createTask({ title: 'Water plants', due: { date: '2026-12-22' }, recurrence: 'every day' })
    await completeUndoable(id, true, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, '2026-12-22')))?.completed_at).not.toBeNull()
  })
})

describe('checking in again (#3177)', () => {
  const TODAY = '2026-12-18' // a Friday
  const future = async (id: string) => (await lineageRows(id)).filter((x) => !x.deleted_at && (x.occurrence_date ?? '') > TODAY)

  it('once today is kept, more check-ins complete no later day', async () => {
    const id = await habit('Read', 'every day', TODAY)
    expect(await checkIn(id, false, { today: TODAY })).not.toBeNull()
    for (let i = 0; i < 4; i++) {
      expect(await checkIn(id, false, { today: TODAY })).toBeNull()
      expect(await checkIn(id, true, { today: TODAY })).toBeNull()
    }
    expect(await future(id)).toEqual([])
    const series = (await db.tasks.get(id))!
    expect(series.due?.date).toBe('2026-12-19')
    expect(habitStats(series, await lineageRows(id), TODAY)?.current).toBe(1)
    expect(checkStateOf(series, await lineageRows(id), TODAY)).toBe('kept')
  })

  it('an extra check-in records today once and leaves both upcoming occurrences alone', async () => {
    const TUESDAY = '2026-12-15'
    const id = await habit('Run', 'every mon, wed, fri', '2026-12-16')
    expect(await checkIn(id, false, { today: TUESDAY })).not.toBeNull()
    expect((await db.tasks.get(occurrenceId(id, TUESDAY)))?.completed_at).toBeTruthy()
    expect(await checkIn(id, false, { today: TUESDAY })).toBeNull()
    expect(await db.tasks.get(occurrenceId(id, '2026-12-16'))).toBeUndefined()
    expect(await db.tasks.get(occurrenceId(id, '2026-12-18'))).toBeUndefined()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-12-16')
  })

  it('a kept day reached by checking in an overdue habit stays the only one', async () => {
    const id = await habit('Read', 'every day', '2026-12-17')
    await checkIn(id, false, { today: TODAY })
    await checkIn(id, false, { today: TODAY })
    await checkIn(id, false, { today: TODAY })
    expect(await future(id)).toEqual([])
  })
})

// PR 192 review: reopening a planned check-in takes back the displayed day's instances, not the occurrence key's.
it('reopenDayExtras clears the displayed day\'s instances, not the stored date\'s', async () => {
  vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
  refreshViewerZone()
  const now = Date.UTC(2026, 9, 14, 12)
  const day = '2026-10-14'
  const due = { date: '2026-10-15', time: '01:00', tz: 'UTC' }
  const times = ['19:00', '21:00']
  const id = await habit('Read', 'every day', due.date)
  await updateTask(id, { due, habit_times: times })
  await mutateMany(planTimesReminders(id, due, times, 0, [], now))
  for (const today of [day, due.date]) await checkInInstance(id, '19:00', false, { today, now })
  const changes = await reopenDayExtras(id, due.date, now + 1)
  const cleared = changes.filter((c) => c.entity === 'habit_instance').map((c) => c.entityId)
  expect(cleared).toEqual([instanceId(id, day, '19:00')])
})

// PR 193 review: Done on an open planned record moved to another time sets the instances of the day it now stands on.
it('dayChoiceExtras follows an open record moved across midnight', async () => {
  vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
  refreshViewerZone()
  const now = Date.UTC(2026, 9, 14, 12)
  const due = { date: '2026-10-15', time: '01:00', tz: 'UTC' }
  const times = ['19:00', '21:00']
  const id = await habit('Read', 'every day', due.date)
  await updateTask(id, { due, habit_times: times })
  const series = (await db.tasks.get(id))!
  await db.tasks.put({ ...series, id: occurrenceId(id, due.date), series_id: id, occurrence_date: due.date, due: { ...due, time: '12:00' }, habit: false, recurrence: null, completed_at: null })
  const changes = await dayChoiceExtras(id, due.date, 'done', now)
  const days = new Set(changes.filter((c) => c.entity === 'habit_instance').map((c) => (c.patch as { date?: string }).date))
  expect([...days]).toEqual([due.date])
})

// PR 193 review: a date-only check-in moved to another date in Calendar still stands on its
// occurrence key in the habit's days, so a whole-day choice acts on that day's instances only.
it('dayChoiceExtras keeps a record moved to another date on its occurrence key', async () => {
  const now = Date.UTC(2026, 9, 14, 12)
  const key = '2026-10-14'
  const moved = '2026-10-15'
  const times = ['19:00', '21:00']
  const id = await habit('Read', 'every day', key)
  await updateTask(id, { due: { date: key }, habit_times: times })
  for (const today of [key, moved]) await checkInInstance(id, '19:00', false, { today, now })
  const series = (await db.tasks.get(id))!
  await db.tasks.put({ ...series, id: occurrenceId(id, key), series_id: id, occurrence_date: key, due: { date: moved }, habit: false, recurrence: null, completed_at: null })
  // The habit's days show the record on its key.
  const rows = await db.tasks.toArray()
  expect(recordsByDate(id, rows).get(key)).toBe('open')
  const days = async (choice: 'done' | 'clear') => new Set((await dayChoiceExtras(id, key, choice, now + 1))
    .filter((c) => c.entity === 'habit_instance').map((c) => c.entityId))
  const done = await days('done')
  expect([...done].every((x) => times.some((tm) => x === instanceId(id, key, tm)))).toBe(true)
  const cleared = await days('clear')
  expect(cleared.has(instanceId(id, key, '19:00'))).toBe(true)
  expect(cleared.has(instanceId(id, moved, '19:00'))).toBe(false)
})

// PR 193 review: after "This and following" from a day, a record of that day still owned by the
// original series is cleared on the day its own series shows it, not the replacement's.
it('reopenDayExtras resolves a record against its own series after a split', async () => {
  vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
  refreshViewerZone()
  const now = Date.UTC(2026, 9, 13, 12)
  const key = '2026-10-15'
  const times = ['19:00', '21:00']
  const due = { date: '2026-10-13', time: '01:00', tz: 'UTC' }
  const id = await habit('Read', 'every day', due.date)
  await updateTask(id, { due, habit_times: times })
  const series = (await db.tasks.get(id))!
  await db.tasks.put({ ...series, id: occurrenceId(id, key), series_id: id, occurrence_date: key, due: { ...due, date: key }, habit: false, recurrence: null, completed_at: now, plan_goal_id: 'goal' })
  for (const today of ['2026-10-14', key]) await checkInInstance(id, '19:00', false, { today, now })
  const { splitFromOccurrence } = await import('./seriesSplitActions')
  const split = await splitFromOccurrence(id, key, { due: { ...due, date: key, time: '12:00' } }, { now, today: due.date })
  expect(split).not.toBeNull()
  expect((await db.tasks.get(occurrenceId(id, key)))?.series_id).toBe(id)
  const cleared = (await reopenDayExtras(id, key, now + 1)).filter((c) => c.entity === 'habit_instance').map((c) => c.entityId)
  expect(cleared).toEqual([instanceId(id, '2026-10-14', '19:00')])
})
