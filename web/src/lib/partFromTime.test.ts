// OpenSpec change part-from-time: a due time gives a task's part of the day, over its stored part.
import { describe, expect, it } from 'vitest'
import { db } from './db'
import { logicalToday } from './dates'
import { compareDueWithParts } from './dayLists'
import { entryPart, type DayEntry } from './dayTimeline'
import { occurrenceId } from './ids'
import { actOnOccurrence } from './occurrenceActions'
import { createTask, mutate, redirectNextEdit } from './ops'
import { splitFromOccurrence } from './seriesSplitActions'
import { dropInDay } from './viewOrderMove'
import type { Task } from './types'
import { dayPartUndoable, eveningUndoable } from './undoActions'
import { topUndo, undoBatch } from './undo'

const today = logicalToday()
const task = (id: string, extra: Partial<Task>) => ({ id, title: id, due: { date: today }, ...extra }) as Task

describe('part from time', () => {
  it('orders a timed task by its time\'s part, not its stored one', () => {
    // The owner's case: a Morning habit's record moved to 14:00 on the calendar.
    const gym = task('gym', { due: { date: today, time: '14:00' }, day_part: 'morning' })
    const morning = task('morning', { day_part: 'morning' })
    const lunch = task('lunch', { due: { date: today, time: '12:30' } })
    const sorted = [gym, lunch, morning].sort(compareDueWithParts())
    expect(sorted.map((x) => x.id)).toEqual(['morning', 'lunch', 'gym'])
  })

  it('places a timed habit entry by its time on the Today timeline', () => {
    const habit = { kind: 'habit', key: 'h', time: '14:00', part: 'morning', kept: false, task: task('h', {}) } as DayEntry
    expect(entryPart(habit, true)).toBe('afternoon')
    expect(entryPart({ ...habit, time: null } as DayEntry, true)).toBe('morning')
  })

  it('setting a part on a timed task drops its time, keeping the date, with Undo', async () => {
    const id = await createTask({ title: 'Call', due: { date: today, time: '09:00' } })
    const r = await dayPartUndoable([id], 'afternoon')
    expect(await db.tasks.get(id)).toMatchObject({ day_part: 'afternoon', evening: false, due: { date: today } })
    expect((await db.tasks.get(id))?.due?.time).toBeUndefined()
    await undoBatch(r.entry!.id)
    expect((await db.tasks.get(id))?.due?.time).toBe('09:00')
  })

  it('Shift+E on a timed task makes it Evening and drops the time', async () => {
    const id = await createTask({ title: 'Read', due: { date: today, time: '09:00' } })
    await eveningUndoable(id, true)
    expect(await db.tasks.get(id)).toMatchObject({ evening: true, day_part: null, due: { date: today } })
    expect((await db.tasks.get(id))?.due?.time).toBeUndefined()
  })

  // PR 225 review: a zoned series whose stored date moves when its time goes.
  const zoned = async (extra: Record<string, unknown> = {}) => createTask({ title: 'Call Tokyo', due: { date: '2027-03-10', time: '00:30', tz: 'Asia/Tokyo' }, start: '2027-03-10', deadline: '2027-03-12', recurrence: 'every day', ...extra } as never)

  it('a zoned series moved to the viewer\'s date keeps its start and deadline offsets', async () => {
    const id = await zoned()
    await dayPartUndoable([id], 'morning')
    expect(await db.tasks.get(id)).toMatchObject({ due: { date: '2027-03-09' }, start: '2027-03-09', deadline: '2027-03-11', day_part: 'morning' })
  })

  // A record already on the viewer's date (the day before the series' own): a skipped occurrence.
  const takenDay = async (id: string) => {
    const rec = (await actOnOccurrence(id, '2027-03-11', { kind: 'skip' }, { today }))!
    const row = (await db.tasks.get(rec))!
    await db.tasks.put({ ...row, id: occurrenceId(id, '2027-03-09'), occurrence_date: '2027-03-09', due: { date: '2027-03-09', time: '00:30', tz: 'Asia/Tokyo' } })
  }

  it('Shift+E is refused where an occurrence already holds the new date', async () => {
    const id = await zoned()
    await takenDay(id)
    await expect(eveningUndoable(id, true)).rejects.toThrow(/Mar/)
    expect((await db.tasks.get(id))?.due).toEqual({ date: '2027-03-10', time: '00:30', tz: 'Asia/Tokyo' })
  })

  it('a part-only line drop is refused there too', async () => {
    const id = await zoned()
    const other = await createTask({ title: 'Other', due: { date: today }, day_part: 'afternoon' })
    await takenDay(id)
    await mutate('user_prefs', 'me', { day_parts: 'on', today_manual_order: [other], today_sort_by: 'position' })
    const host = { entity: 'user_prefs', id: 'me', page: 'today' } as const
    const r = await dropInDay(host, [(await db.tasks.get(id))!, (await db.tasks.get(other))!], id, { kind: 'day', at: { after: other }, part: 'afternoon' })
    expect(r?.entry ?? null).toBeNull()
    expect((await db.tasks.get(id))?.due).toEqual({ date: '2027-03-10', time: '00:30', tz: 'Asia/Tokyo' })
  })

  it('a day and part drop onto a taken date names the date refused, not a sorting reason', async () => {
    const id = await zoned({ due: { date: '2027-03-12', time: '00:30', tz: 'Asia/Tokyo' }, start: null, deadline: null })
    // Dropped on the viewer's 13th: stored as the 14th in Tokyo, then the 13th once the time goes.
    const rec = (await actOnOccurrence(id, '2027-03-20', { kind: 'skip' }, { today }))!
    const row = (await db.tasks.get(rec))!
    await db.tasks.put({ ...row, id: occurrenceId(id, '2027-03-13'), occurrence_date: '2027-03-13', due: { date: '2027-03-13' } })
    const other = await createTask({ title: 'Other', due: { date: today }, day_part: 'afternoon' })
    await mutate('user_prefs', 'me', { day_parts: 'on', upcoming_manual_order: [other], today_manual_order: [other] })
    const host = { entity: 'user_prefs', id: 'me', page: 'upcoming' } as const
    const r = await dropInDay(host, [(await db.tasks.get(id))!, (await db.tasks.get(other))!], id, { kind: 'day', at: { after: other }, date: '2027-03-13', part: 'morning' })
    expect(r?.entry ?? null).toBeNull()
    expect(r?.label).toMatch(/was skipped/)
  })

  // PR 225 review: Shift+E on a timed series reaches its open records as a pair, time and part.
  it('Shift+E on a timed Morning series moves its open records to Evening, with Undo; one with its own part keeps its time', async () => {
    const id = await createTask({ title: 'Stretch', due: { date: '2027-03-10', time: '09:00' }, day_part: 'morning', recurrence: 'every day' } as never)
    const series = (await db.tasks.get(id))!
    const record = (date: string, extra: Partial<Task>) => db.tasks.put({ ...series, id: occurrenceId(id, date), recurrence: null, series_id: id, occurrence_date: date, due: { date, time: '09:00' }, ...extra } as Task)
    await record('2027-03-12', {})
    await record('2027-03-13', { day_part: 'afternoon' })
    await eveningUndoable(id, true)
    expect(await db.tasks.get(occurrenceId(id, '2027-03-12'))).toMatchObject({ evening: true, day_part: null, due: { date: '2027-03-12' } })
    expect((await db.tasks.get(occurrenceId(id, '2027-03-12')))?.due?.time).toBeUndefined()
    expect(await db.tasks.get(occurrenceId(id, '2027-03-13'))).toMatchObject({ day_part: 'afternoon', due: { date: '2027-03-13', time: '09:00' } })
    await undoBatch(topUndo(await db.assistantUndo.toArray())!.id)
    expect(await db.tasks.get(occurrenceId(id, '2027-03-12'))).toMatchObject({ evening: false, day_part: 'morning', due: { date: '2027-03-12', time: '09:00' } })
  })

  it('a habit with several times keeps them: a part choice says its times set its part', async () => {
    const id = await createTask({ title: 'Water', recurrence: 'every day', due: { date: today, time: '09:00' } } as never)
    await mutate('task', id, { habit: true, habit_times: ['09:00', '13:00'] })
    const r = await dayPartUndoable([id], 'evening')
    expect(r.entry).toBeNull()
    expect(r.label).toBe('Its times set its part of the day')
    expect(await db.tasks.get(id)).toMatchObject({ due: { date: today, time: '09:00' }, habit_times: ['09:00', '13:00'] })
    await expect(eveningUndoable(id, true)).rejects.toThrow('Its times set its part of the day')
  })

  it('an Upcoming line drop leaves a habit with several times alone and says why (PR 225 follow-up)', async () => {
    const id = await createTask({ title: 'Water', recurrence: 'every day', due: { date: today, time: '09:00' } } as never)
    await mutate('task', id, { habit: true, habit_times: ['09:00', '13:00'] })
    const other = await createTask({ title: 'Other', due: { date: today }, evening: true })
    await mutate('user_prefs', 'me', { day_parts: 'on', today_manual_order: [other] })
    const host = { entity: 'user_prefs', id: 'me', page: 'upcoming' } as const
    const r = await dropInDay(host, [(await db.tasks.get(id))!, (await db.tasks.get(other))!], id, { kind: 'day', at: { after: other }, part: 'evening' })
    expect(r).toEqual({ entry: null, label: 'Its times set its part of the day' })
    expect((await db.tasks.get(id))?.due).toEqual({ date: today, time: '09:00' })
    expect((await db.userPrefs.get('me'))?.today_manual_order).toEqual([other])
  })

  it('This and following skips the old series\' date check: the split plans the new piece', async () => {
    const id = await zoned()
    await takenDay(id)
    let ran = false
    const drop = redirectNextEdit(id, async () => { ran = true; return null })
    await eveningUndoable(id, true)
    drop()
    expect(ran).toBe(true)
  })

  it('This and following leaves the piece\'s start and deadline to the split (PR 225 follow-up)', async () => {
    const id = await zoned()
    let piece: string | null = null
    const drop = redirectNextEdit(id, async (patch) => { piece = (await splitFromOccurrence(id, '2027-03-20', patch, { today: '2027-03-01' }))?.id ?? null; return piece })
    await eveningUndoable(id, true)
    drop()
    expect(piece).not.toBeNull()
    expect(await db.tasks.get(piece!)).toMatchObject({ due: { date: '2027-03-20' }, start: '2027-03-20', deadline: '2027-03-22', evening: true })
  })

  it('Shift+E on a timed series without a part leaves a record with its own part at its time (PR 225 review)', async () => {
    const id = await createTask({ title: 'Walk', due: { date: '2027-03-10', time: '09:00' }, recurrence: 'every day' } as never)
    const series = (await db.tasks.get(id))!
    await db.tasks.put({ ...series, id: occurrenceId(id, '2027-03-12'), recurrence: null, series_id: id, occurrence_date: '2027-03-12', due: { date: '2027-03-12', time: '09:00' }, day_part: 'afternoon', evening: false } as Task)
    await eveningUndoable(id, true)
    expect(await db.tasks.get(occurrenceId(id, '2027-03-12'))).toMatchObject({ day_part: 'afternoon', evening: false, due: { date: '2027-03-12', time: '09:00' } })
  })
})
