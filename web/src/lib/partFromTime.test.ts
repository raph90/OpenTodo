// OpenSpec change part-from-time: a due time gives a task's part of the day, over its stored part.
import { describe, expect, it } from 'vitest'
import { useDatabase, db } from './db'
import { logicalToday } from './dates'
import { compareDueWithParts } from './dayLists'
import { entryPart, type DayEntry } from './dayTimeline'
import { createTask } from './ops'
import type { Task } from './types'
import { dayPartUndoable, eveningUndoable } from './undoActions'
import { undoBatch } from './undo'

const today = logicalToday()
const task = (id: string, extra: Partial<Task>) => ({ id, title: id, due: { date: today }, ...extra }) as Task

describe('part from time', () => {
  useDatabase()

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
})
