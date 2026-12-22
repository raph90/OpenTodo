// Plan from a list on Today (fork: today-plan-list): a task dropped from the planning list is planned
// for today, and given a part of the day when dropped on that part's heading; one step with Undo.
import { describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { createTask, getDeviceId, resetDeviceId } from './ops'
import { undoBatch } from './undo'
import { todayPlanUndoable } from './undoActions'

let n = 0
async function fresh() {
  useDatabase(`today-plan-${Date.now()}-${n++}`)
  resetDeviceId()
  await getDeviceId()
}
const TODAY = '2026-11-11'

describe('planning a task for today from the list', () => {
  it('plans an undated task for today', async () => {
    await fresh()
    const id = await createTask({ title: 'Write the brief' })
    const r = await todayPlanUndoable([id], undefined, TODAY)
    expect(r.label).toBe('Scheduled for today')
    expect((await db.tasks.get(id))?.due).toEqual({ date: TODAY })
  })

  it('a drop on the Evening heading plans for today in the evening, undone in one step', async () => {
    await fresh()
    const id = await createTask({ title: 'Call Ana', due: { date: '2026-11-20' } })
    const r = await todayPlanUndoable([id], 'evening', TODAY)
    expect(await db.tasks.get(id)).toMatchObject({ due: { date: TODAY }, evening: true, day_part: null })
    await undoBatch(r.entry!.id)
    expect(await db.tasks.get(id)).toMatchObject({ due: { date: '2026-11-20' }, evening: false })
  })

  it('a parked task leaves Someday when planned, and Undo parks it again', async () => {
    await fresh()
    const id = await createTask({ title: 'Learn Welsh', start: 'someday' })
    const r = await todayPlanUndoable([id], undefined, TODAY)
    expect(await db.tasks.get(id)).toMatchObject({ due: { date: TODAY }, start: null })
    await undoBatch(r.entry!.id)
    expect(await db.tasks.get(id)).toMatchObject({ due: null, start: 'someday' })
  })

  it('an undated task starting later today is planned for today, its start cleared, in one Undo step', async () => {
    await fresh()
    const id = await createTask({ title: 'Ring the bank', start: TODAY, start_time: '17:00' })
    const r = await todayPlanUndoable([id], undefined, TODAY)
    expect(await db.tasks.get(id)).toMatchObject({ due: { date: TODAY }, start: null, start_time: null })
    await undoBatch(r.entry!.id)
    expect(await db.tasks.get(id)).toMatchObject({ due: null, start: TODAY, start_time: '17:00' })
  })

  it('a task starting on a later day starts now when planned for today, in one Undo step', async () => {
    await fresh()
    const id = await createTask({ title: 'Book the venue', project_id: 'p1', start: '2026-11-20', start_time: '09:00' })
    const r = await todayPlanUndoable([id], undefined, TODAY)
    expect(await db.tasks.get(id)).toMatchObject({ due: { date: TODAY }, start: null, start_time: null })
    await undoBatch(r.entry!.id)
    expect(await db.tasks.get(id)).toMatchObject({ due: null, start: '2026-11-20', start_time: '09:00' })
  })

  it('a task in a morning slot dropped on Evening leaves the slot, and Undo puts it back', async () => {
    await fresh()
    const { createSlot } = await import('./slots')
    const id = await createTask({ title: 'Reply to Sam', due: { date: TODAY } })
    const other = await createTask({ title: 'File receipts', due: { date: TODAY } })
    const { id: sid } = await createSlot({ date: TODAY, start: '09:00', minutes: 60, title: 'Admin' })
    await db.slots.update(sid, { task_ids: [id, other] })
    const r = await todayPlanUndoable([id], 'evening', TODAY)
    expect(r.label).toBe('Scheduled for today')
    expect(await db.tasks.get(id)).toMatchObject({ evening: true })
    expect((await db.slots.get(sid))!.task_ids).toEqual([other])
    await undoBatch(r.entry!.id)
    expect((await db.slots.get(sid))!.task_ids).toEqual([id, other])
    expect(await db.tasks.get(id)).toMatchObject({ evening: false })
  })

  it('a multi-day task keeps its span when planned for today, and Undo puts it back', async () => {
    await fresh()
    const id = await createTask({ title: 'Conference', start: '2026-11-20', due: { date: '2026-11-22' }, span: true })
    const r = await todayPlanUndoable([id], undefined, TODAY)
    expect(await db.tasks.get(id)).toMatchObject({ start: TODAY, due: { date: '2026-11-13' }, span: true })
    await undoBatch(r.entry!.id)
    expect(await db.tasks.get(id)).toMatchObject({ start: '2026-11-20', due: { date: '2026-11-22' } })
  })

  it('a task only taken out of a slot by Any time still counts in the toast', async () => {
    await fresh()
    const { createSlot } = await import('./slots')
    const id = await createTask({ title: 'Reply to Sam', due: { date: TODAY } })
    const { id: sid } = await createSlot({ date: TODAY, start: '09:00', minutes: 60, title: 'Admin' })
    await db.slots.update(sid, { task_ids: [id] })
    const r = await todayPlanUndoable([id], null, TODAY)
    expect(r.label).toBe('Scheduled for today')
    expect((await db.slots.get(sid))!.task_ids).toEqual([])
  })

  it('a task already today only moves to the part', async () => {
    await fresh()
    const id = await createTask({ title: 'Stretch', due: { date: TODAY } })
    await todayPlanUndoable([id], 'morning', TODAY)
    expect(await db.tasks.get(id)).toMatchObject({ due: { date: TODAY }, day_part: 'morning' })
  })
})
