// Scheduling an activity (fork: plan-activities): a task named as the activity, due then, linked
// to log it when completed; one step with Undo. Quick add's `&name` links the same way.
import { describe, expect, it } from 'vitest'
import { dayTotals } from './activities'
import { createActivity } from './activityActions'
import { db, useDatabase } from './db'
import { completeTask, createTask, getDeviceId, resetDeviceId } from './ops'
import { activityDragId, activityOfDrag, scheduleActivity, type Scheduled } from './scheduleActivity'
import { createSlot, MAX_SLOT_TASKS } from './slots'
import { undoBatch } from './undo'
import { planSourceTasks } from '../app/calendar/planSource'

let n = 0
async function fresh() {
  useDatabase(`schedule-activity-${Date.now()}-${n++}`)
  resetDeviceId()
  await getDeviceId()
}
const links = async (taskId: string) => (await db.effects.toArray()).filter((e) => e.source_id === taskId && !e.deleted_at)

describe('scheduling an activity', () => {
  it('drag ids keep activities apart from tasks', () => {
    expect(activityOfDrag(activityDragId('a1'))).toBe('a1')
    expect(activityOfDrag('a1')).toBeNull()
  })

  it('makes a linked task at the time, which logs the activity when done; Undo takes it back', async () => {
    await fresh()
    const walk = await createActivity({ title: 'Walk', serving: 3, unit: 'km' })
    const r = (await scheduleActivity(walk, { date: '2026-10-14', time: '07:30' })) as Scheduled
    expect(r.label).toBe('Scheduled Walk')
    expect(await db.tasks.get(r.id)).toMatchObject({ title: 'Walk', due: { date: '2026-10-14', time: '07:30' } })
    expect(await links(r.id)).toEqual([expect.objectContaining({ target_kind: 'activity', target_id: walk })])
    await completeTask(r.id)
    expect([...dayTotals(walk, await db.habitTallies.toArray()).values()].reduce((a, b) => a + b, 0)).toBe(3)
    await fresh()
    const swim = await createActivity({ title: 'Swim', serving: 1, unit: '' })
    const s = (await scheduleActivity(swim, { date: '2026-10-14' })) as Scheduled
    await undoBatch(s.entry!.id)
    expect((await db.tasks.get(s.id))?.deleted_at).toBeTruthy()
  })

  it('into a slot: the task, its link and its place are one step; a full slot refuses before anything is made', async () => {
    await fresh()
    const walk = await createActivity({ title: 'Walk', serving: 1, unit: '' })
    const slot = await createSlot({ title: 'Outside', date: '2026-10-14', start: '07:00', minutes: 60 })
    const r = (await scheduleActivity(walk, null, { slotId: slot.id })) as Scheduled
    expect(await db.tasks.get(r.id)).toMatchObject({ title: 'Walk', due: { date: '2026-10-14' } })
    expect((await db.slots.get(slot.id))?.task_ids).toEqual([r.id])
    await undoBatch(r.entry!.id)
    expect((await db.tasks.get(r.id))?.deleted_at).toBeTruthy()
    expect((await db.slots.get(slot.id))?.task_ids ?? []).toEqual([])
    await db.slots.update(slot.id, { task_ids: Array.from({ length: MAX_SLOT_TASKS }, (_, i) => `t${i}`) })
    const before = await db.tasks.count()
    expect(await scheduleActivity(walk, null, { slotId: slot.id })).toEqual({ error: `A slot holds up to ${MAX_SLOT_TASKS} tasks.` })
    expect(await db.tasks.count()).toBe(before)
  })

  it("quick add's activity_id links the new task", async () => {
    await fresh()
    const walk = await createActivity({ title: 'Walk', serving: 1, unit: '' })
    const id = await createTask({ title: 'Walk by the river', activity_id: walk })
    expect(await links(id)).toEqual([expect.objectContaining({ target_kind: 'activity', target_id: walk })])
  })

  it('a slot moved to another day while an activity is scheduled into it takes the new task with it', async () => {
    await fresh()
    const { moveSlot } = await import('./slots')
    const walk = await createActivity({ title: 'Walk', serving: 1, unit: '' })
    const slot = await createSlot({ title: 'Outside', date: '2026-10-14', start: '07:00', minutes: 60 })
    // The calendar's view of the slot, read before the scheduling: it does not have the new task.
    const view = { key: `slot:${slot.id}`, slot: (await db.slots.get(slot.id))!, start: 420, end: 480, open: [], done: [], estimate: 0, counted: 60, overfull: false, instanceIds: [], instanceRecords: [], instances: { done: 0, total: 0 } }
    const [a] = (await Promise.all([scheduleActivity(walk, null, { slotId: slot.id }), moveSlot(view, '2026-10-15', 420)])) as [Scheduled, unknown]
    expect((await db.slots.get(slot.id))).toMatchObject({ date: '2026-10-15', task_ids: [a.id] })
    expect((await db.tasks.get(a.id))?.due).toEqual({ date: '2026-10-15' })
  })

  it('two schedulings into one slot at once both stay in it', async () => {
    await fresh()
    const walk = await createActivity({ title: 'Walk', serving: 1, unit: '' })
    const slot = await createSlot({ title: 'Outside', date: '2026-10-14', start: '07:00', minutes: 60 })
    const [a, b] = (await Promise.all([scheduleActivity(walk, null, { slotId: slot.id }), scheduleActivity(walk, null, { slotId: slot.id })])) as Scheduled[]
    expect(((await db.slots.get(slot.id))?.task_ids ?? []).sort()).toEqual([a.id, b.id].sort())
  })

  it('a task dropped into a slot while an activity is scheduled into it: both stay', async () => {
    await fresh()
    const { addTaskToSlot, placeTaskInSlot } = await import('./slots')
    const walk = await createActivity({ title: 'Walk', serving: 1, unit: '' })
    const slot = await createSlot({ title: 'Outside', date: '2026-10-14', start: '07:00', minutes: 60 })
    const bins = await createTask({ title: 'Bins', due: { date: '2026-10-14' }, estimate_minutes: 5 })
    const post = await createTask({ title: 'Post', due: { date: '2026-10-14' }, estimate_minutes: 5 })
    const [a] = (await Promise.all([scheduleActivity(walk, null, { slotId: slot.id }), addTaskToSlot(slot.id, bins), placeTaskInSlot(slot.id, post, null)])) as [Scheduled, unknown, unknown]
    expect(((await db.slots.get(slot.id))?.task_ids ?? []).sort()).toEqual([a.id, bins, post].sort())
  })

  it('a removal while an activity is scheduled into the same slot: the new one stays, the removed one goes', async () => {
    await fresh()
    const { addTaskToSlot, takeOutOfSlot } = await import('./slots')
    const walk = await createActivity({ title: 'Walk', serving: 1, unit: '' })
    const slot = await createSlot({ title: 'Outside', date: '2026-10-14', start: '07:00', minutes: 60 })
    const bins = await createTask({ title: 'Bins', due: { date: '2026-10-14' }, estimate_minutes: 5 })
    await addTaskToSlot(slot.id, bins)
    const stale = (await db.slots.get(slot.id))!
    const [a] = (await Promise.all([scheduleActivity(walk, null, { slotId: slot.id }), takeOutOfSlot(stale, bins)])) as [Scheduled, unknown]
    expect((await db.slots.get(slot.id))?.task_ids).toEqual([a.id])
  })

  it('stamps a slot write after the newest clock another tab of this device persisted', async () => {
    await fresh()
    const { HLC_META, hlcLast } = await import('./hlc')
    const walk = await createActivity({ title: 'Walk', serving: 1, unit: '' })
    const slot = await createSlot({ title: 'Outside', date: '2026-10-14', start: '07:00', minutes: 60 })
    const ahead = hlcLast() + 60_000
    await db.meta.put({ key: HLC_META, value: ahead })
    await scheduleActivity(walk, null, { slotId: slot.id })
    const sent = (await db.outbox.toArray()).filter((o) => o.entity === 'slot' && o.field === 'task_ids')
    expect(Math.max(...sent.map((o) => o.ts))).toBeGreaterThan(ahead)
  })

  it('a task created done with its activity logs a serving (Log a win with &name)', async () => {
    await fresh()
    const walk = await createActivity({ title: 'Walk', serving: 2, unit: 'km' })
    await createTask({ title: 'Walked to work', activity_id: walk, completed: true })
    expect([...dayTotals(walk, await db.habitTallies.toArray()).values()].reduce((a, b) => a + b, 0)).toBe(2)
  })

  it('pasted lines read the activities for their & names', async () => {
    await fresh()
    const walk = await createActivity({ title: 'Walk', serving: 1, unit: '' })
    const { pastedInputs } = await import('../app/QuickAdd')
    const inputs = await pastedInputs(['Walk the long way &walk', 'Buy milk'], { today: '2026-10-14', now: '10:00', languages: ['en'], projects: [] })
    expect(inputs).toEqual([{ title: 'Walk the long way', activity_id: walk }, { title: 'Buy milk' }])
  })

  it('the planning list offers the activities by name', async () => {
    await fresh()
    await createActivity({ title: 'Walk', serving: 1, unit: '' })
    await createActivity({ title: 'Read', serving: 1, unit: '' })
    await createTask({ title: 'Inbox task' })
    const tasks = await db.tasks.toArray()
    const list = planSourceTasks({ key: 'activities', kind: 'list', label: 'Activities' }, { projects: [], labels: [], views: [], tasks, today: '2026-10-14' })
    expect(list.map((x) => x.title)).toEqual(['Read', 'Walk'])
  })
})
