// Scheduling an activity (fork: plan-activities): a task named as the activity, due then, linked
// to log it when completed; one step with Undo. Quick add's `&name` links the same way.
import { describe, expect, it } from 'vitest'
import { dayTotals } from './activities'
import { createActivity } from './activityActions'
import { db, useDatabase } from './db'
import { completeTask, createTask, getDeviceId, resetDeviceId } from './ops'
import { activityDragId, activityOfDrag, scheduleActivity } from './scheduleActivity'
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
    const r = (await scheduleActivity(walk, { date: '2026-10-14', time: '07:30' }))!
    expect(r.label).toBe('Scheduled Walk')
    expect(await db.tasks.get(r.id)).toMatchObject({ title: 'Walk', due: { date: '2026-10-14', time: '07:30' } })
    expect(await links(r.id)).toEqual([expect.objectContaining({ target_kind: 'activity', target_id: walk })])
    await completeTask(r.id)
    expect([...dayTotals(walk, await db.habitTallies.toArray()).values()].reduce((a, b) => a + b, 0)).toBe(3)
    await fresh()
    const swim = await createActivity({ title: 'Swim', serving: 1, unit: '' })
    const s = (await scheduleActivity(swim, { date: '2026-10-14' }))!
    await undoBatch(s.entry!.id)
    expect((await db.tasks.get(s.id))?.deleted_at).toBeTruthy()
  })

  it("quick add's activity_id links the new task", async () => {
    await fresh()
    const walk = await createActivity({ title: 'Walk', serving: 1, unit: '' })
    const id = await createTask({ title: 'Walk by the river', activity_id: walk })
    expect(await links(id)).toEqual([expect.objectContaining({ target_kind: 'activity', target_id: walk })])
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
