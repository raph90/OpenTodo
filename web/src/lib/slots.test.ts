// OpenSpec change calendar-slots, task 2.1: the tasks a slot shows (D2), the add,
// move, take-out and delete batches (D3, D5) and the capacity contribution (D6).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { dayLoad } from './calendar'
import { refreshViewerZone } from './dates'
import { platform } from './platform'
import { calendarDays } from './calendarDays'
import { db, useDatabase } from './db'
import { instanceId } from './habitInstances'
import { createTask, DEFAULTS, resetDeviceId, SLOT_DEFAULTS, updateTask } from './ops'
import { planLoad } from './plan'
import {
  addChanges, addTaskToSlot, clampSlotMinutes, createSlot, deleteSlot, MAX_SLOT_TASKS, moveChanges, moveSlot, nextFreeStart, placeChanges, placeTaskInSlot, resizeSlot,
  addInstanceToSlot, slotAt, slotCapacity, slotCount, slotName, slotOf, slotsOnDate, takeInstanceOutOfSlot, takeOutOfSlot,
} from './slots'
import type { HabitInstance, Slot, Task } from './types'
import { undoBatch } from './undo'

const slot = (over: Partial<Slot>): Slot => ({ ...SLOT_DEFAULTS, id: 's1', date: '2026-11-04', start: '16:00', minutes: 45, _clock: {}, ...over } as Slot)
const task = (over: Partial<Task>): Task => ({ ...(DEFAULTS.task as Omit<Task, 'id' | '_clock'>), id: 't', title: 't', due: { date: '2026-11-04' }, _clock: {}, ...over } as Task)
const byId = (...tasks: Task[]) => new Map(tasks.map((x) => [x.id, x]))
const WED = '2026-11-04'

describe('tasks a slot shows (D2)', () => {
  it('shows listed open tasks in order, completed ones after them, and skips moved, deleted and unknown ids', () => {
    const tasks = byId(
      task({ id: 'a', estimate_minutes: 5 }), task({ id: 'b', completed_at: 1 }), task({ id: 'c', due: null, estimate_minutes: 10 }),
      task({ id: 'moved', due: { date: '2026-11-05' } }), task({ id: 'gone', deleted_at: 1 }),
    )
    const [v] = slotsOnDate([slot({ task_ids: ['b', 'moved', 'a', 'gone', 'unknown', 'c'] })], WED, tasks)
    expect(v.open.map((x) => x.id)).toEqual(['a', 'c'])
    expect(v.done.map((x) => x.id)).toEqual(['b'])
    expect(v.start).toBe(960)
    expect(v.end).toBe(1005)
    expect(v.estimate).toBe(15)
    expect(v.counted).toBe(45)
    expect(v.overfull).toBe(false)
  })

  it('a task listed by two slots of the day shows in the one created first', () => {
    const tasks = byId(task({ id: 'a' }))
    const views = slotsOnDate([slot({ id: 'late', created_at: 20, task_ids: ['a'] }), slot({ id: 'early', created_at: 10, start: '09:00', task_ids: ['a'] })], WED, tasks)
    expect(views.find((v) => v.slot.id === 'early')!.open).toHaveLength(1)
    expect(views.find((v) => v.slot.id === 'late')!.open).toHaveLength(0)
  })

  it('deleted slots and slots without a date are not drawn; an empty title reads "Slot"', () => {
    expect(slotsOnDate([slot({ deleted_at: 1 }), slot({ id: 'x', date: null })], WED, new Map())).toEqual([])
    expect(slotName(slot({ title: '  ' }))).toBe('Slot')
    expect(slotName(slot({ title: 'Admin' }))).toBe('Admin')
  })

  it('the grid draws the slot once and not its tasks as blocks or in the lane', () => {
    const a = task({ id: 'a', estimate_minutes: 5 })
    const timed = task({ id: 'timed', due: { date: WED, time: '10:00' }, estimate_minutes: 60 })
    const views = new Map([[WED, slotsOnDate([slot({ task_ids: ['a'] })], WED, byId(a, timed))]])
    const [day] = calendarDays([WED], [a, timed], [], undefined, views)
    expect(day.lane).toEqual([])
    expect([...day.blocks.keys()]).toEqual(['timed'])
    expect(day.layout.blocks.map((b) => b.id).sort()).toEqual(['slot:s1', 'timed'])
    expect(day.slots.get('slot:s1')!.open).toHaveLength(1)
  })

  it('finds the slot under a placement and the slot of a list row', () => {
    const views = slotsOnDate([slot({ task_ids: ['a'] })], WED, byId(task({ id: 'a' })))
    expect(slotAt(views, 970)?.slot.id).toBe('s1')
    expect(slotAt(views, 1005)).toBeNull()
    expect(slotOf(task({ id: 'a' }), [slot({ task_ids: ['a'] })])?.id).toBe('s1')
    expect(slotOf(task({ id: 'a', due: { date: '2026-11-05' } }), [slot({ task_ids: ['a'] })])).toBeNull()
  })
})

describe('capacity (D6)', () => {
  it('"Slot counted once": a 45-minute slot with 25 minutes of tasks and a 1-hour block count 1 h 45 m', () => {
    const a = task({ id: 'a', estimate_minutes: 10 }), b = task({ id: 'b', estimate_minutes: 15 })
    const block = task({ id: 'blk', due: { date: WED, time: '09:00' }, estimate_minutes: 60 })
    const views = slotsOnDate([slot({ task_ids: ['a', 'b'] })], WED, byId(a, b, block))
    const load = dayLoad([a, b, block], WED, 480, 0, slotCapacity(views))
    expect(load.planned).toBe(105)
    expect(planLoad([a, b, block], [], [], WED, 480, undefined, slotCapacity(views)).total).toBe(105)
  })

  it('"Overfull": 50 minutes of tasks in a 45-minute slot count 50 minutes', () => {
    const a = task({ id: 'a', estimate_minutes: 30 }), b = task({ id: 'b', estimate_minutes: 20 })
    const [v] = slotsOnDate([slot({ task_ids: ['a', 'b'] })], WED, byId(a, b))
    expect(v.overfull).toBe(true)
    expect(v.counted).toBe(50)
    expect(dayLoad([a, b], WED, 480, 0, slotCapacity([v])).planned).toBe(50)
  })

  it('unestimated tasks in a slot are covered by its length', () => {
    const a = task({ id: 'a' })
    const views = slotsOnDate([slot({ task_ids: ['a'] })], WED, byId(a))
    expect(dayLoad([a], WED, 480, 0, slotCapacity(views))).toMatchObject({ planned: 45, unestimated: 0 })
  })
})

describe('batches (D3, D5)', () => {
  it('adding dates the task to the slot, appends it and takes it out of the day\'s other slots', () => {
    const s = slot({ task_ids: ['x'] })
    const other = slot({ id: 's2', task_ids: ['a', 'y'] })
    const r = addChanges(s, { id: 'a', due: { date: '2026-11-06', time: '10:00' } }, { date: '2026-11-06', time: '10:00' }, [s, other], true)
    expect('changes' in r && r.changes).toEqual([
      { entity: 'slot', entityId: 's1', patch: { task_ids: ['x', 'a'] } },
      { entity: 'task', entityId: 'a', patch: { due: { date: WED } } },
      { entity: 'slot', entityId: 's2', patch: { task_ids: ['y'] } },
    ])
  })

  it('a viewer\'s task is added only when already due on the day; a full slot refuses', () => {
    const s = slot({})
    expect(addChanges(s, { id: 'a', due: { date: '2026-11-06' } }, { date: '2026-11-06' }, [s], false)).toEqual({ error: "You can't change this task's date" })
    const ok = addChanges(s, { id: 'a', due: { date: WED } }, { date: WED }, [s], false)
    expect('changes' in ok && ok.changes).toEqual([{ entity: 'slot', entityId: 's1', patch: { task_ids: ['a'] } }])
    const full = slot({ task_ids: Array.from({ length: MAX_SLOT_TASKS }, (_, i) => `t${i}`) })
    expect(addChanges(full, { id: 'a', due: null }, null, [full], true)).toEqual({ error: 'A slot holds up to 20 tasks.' })
  })

  it('moving to another day dates the shown tasks the user may edit', () => {
    const a = task({ id: 'a' }), b = task({ id: 'b', project_id: 'shared' })
    const [v] = slotsOnDate([slot({ task_ids: ['a', 'b'] })], WED, byId(a, b))
    const viewer = new Map([['shared', { projectId: 'shared', role: 'viewer' as const, ownerId: 'o', members: [] }]])
    const r = moveChanges(v, '2026-11-05', 540, viewer)
    expect('changes' in r && r.changes).toEqual([
      { entity: 'slot', entityId: 's1', patch: { date: '2026-11-05', start: '09:00' } },
      { entity: 'task', entityId: 'a', patch: { due: { date: '2026-11-05' } } },
    ])
    expect(clampSlotMinutes(5)).toBe(15)
    expect(clampSlotMinutes(1000)).toBe(480)
    expect(clampSlotMinutes(52)).toBe(45)
  })

  it('the next free quarter hour skips busy intervals', () => {
    expect(nextFreeStart(607, [])).toBe(615)
    expect(nextFreeStart(607, [{ start: 600, end: 660 }])).toBe(660)
  })
})

let n = 0
describe('writes with one Undo', () => {
  beforeEach(() => {
    useDatabase(`slots-${Date.now()}-${n++}`)
    resetDeviceId()
  })

  it("moving a slot takes along a task due on its day in the viewer's zone, though its stored date is the next day", async () => {
    vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
    refreshViewerZone()
    try {
      const id = await createTask({ title: 'Call the bank', due: { date: '2026-11-05', time: '00:30', tz: 'UTC' } })
      const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45, title: 'Admin' })
      await db.slots.update(sid, { task_ids: [id] })
      const s = (await db.slots.get(sid))!
      const view = slotsOnDate([s], WED, new Map([[id, { ...(await db.tasks.get(id))!, due: { date: WED, time: '19:30' } }]]))[0]
      await moveSlot(view, '2026-11-12', 960)
      expect((await db.tasks.get(id))!.due).toEqual({ date: '2026-11-12' })
    } finally { vi.restoreAllMocks(); refreshViewerZone() }
  })

  it('moving a slot leaves a listed subtask kept open under a completed parent where it is', async () => {
    const parent = await createTask({ title: 'Move house', due: { date: WED } })
    const child = await createTask({ title: 'Book the van', parent_id: parent, due: { date: WED } })
    await db.tasks.update(parent, { completed_at: Date.now() })
    const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45, title: 'Admin' })
    await db.slots.update(sid, { task_ids: [child] })
    const view = slotsOnDate([(await db.slots.get(sid))!], WED, new Map())[0]
    await moveSlot(view, '2026-11-12', 960)
    expect((await db.slots.get(sid))!.date).toBe('2026-11-12')
    expect((await db.tasks.get(child))!.due).toEqual({ date: WED })
  })

  it('moving a slot in Work leaves a listed task of another workspace where it is', async () => {
    const { switchTo } = await import('./workspaces')
    const ws = (id: string, extra = {}) => ({ id, name: id, icon: '', color: '', default: false, role: 'owner', ownerId: 'me', ...extra })
    await db.workspaces.bulkPut([ws('w-p', { default: true }), ws('w-work')] as never)
    await db.projects.bulkPut([{ id: 'site', name: 'Site', workspace_id: 'w-work', position: 1, created_at: 1, deleted_at: null }, { id: 'home', name: 'Home', workspace_id: 'w-p', position: 2, created_at: 1, deleted_at: null }] as never)
    await switchTo('w-work')
    const inWork = await createTask({ title: 'Send the invoice', project_id: 'site', due: { date: WED } })
    const personal = await createTask({ title: 'Book the dentist', project_id: 'home', due: { date: WED } })
    const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45, title: 'Admin' })
    await db.slots.update(sid, { task_ids: [inWork, personal] })
    {
      const s = (await db.slots.get(sid))!
      const view = slotsOnDate([s], WED, new Map([[inWork, (await db.tasks.get(inWork))!]]))[0]
      await moveSlot(view, '2026-11-12', 960)
      expect((await db.tasks.get(inWork))!.due).toEqual({ date: '2026-11-12' })
      expect((await db.tasks.get(personal))!.due).toEqual({ date: WED })
    }
  })

  it('moving a slot moves only the tasks it shows: a task the day\'s earlier slot also lists stays', async () => {
    const id = await createTask({ title: 'Reply to Marco', due: { date: WED } })
    const { id: early } = await createSlot({ date: WED, start: '09:00', minutes: 45, title: 'Morning' })
    const { id: late } = await createSlot({ date: WED, start: '16:00', minutes: 45, title: 'Admin' })
    await db.slots.update(early, { task_ids: [id] })
    await db.slots.update(late, { task_ids: [id] })
    const lateSlot = (await db.slots.get(late))!
    const view = slotsOnDate([(await db.slots.get(early))!, lateSlot], WED, new Map([[id, (await db.tasks.get(id))!]])).find((v) => v.slot.id === late)!
    await moveSlot({ ...view, open: [(await db.tasks.get(id))!] }, '2026-11-12', 960)
    expect((await db.slots.get(late))!.date).toBe('2026-11-12')
    expect((await db.tasks.get(id))!.due).toEqual({ date: WED })
  })

  it('a Someday task, or one starting later, starts when placed in a slot, and the same Undo parks it again', async () => {
    const parked = await createTask({ title: 'Paint the shed', start: 'someday' })
    const later = await createTask({ title: 'Renew passport', due: { date: WED }, start: '2026-11-20', start_time: '09:00' })
    const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45, title: 'Admin' })
    const a = await placeTaskInSlot(sid, parked, null)
    const b = await placeTaskInSlot(sid, later, null)
    expect(await db.tasks.get(parked)).toMatchObject({ start: null, due: { date: WED } })
    expect(await db.tasks.get(later)).toMatchObject({ start: null, start_time: null, due: { date: WED } })
    await undoBatch(b.entry!.id)
    await undoBatch(a.entry!.id)
    expect(await db.tasks.get(parked)).toMatchObject({ start: 'someday', due: null })
    expect(await db.tasks.get(later)).toMatchObject({ start: '2026-11-20', start_time: '09:00' })
    expect((await db.slots.get(sid))!.task_ids).toEqual([])
  })

  it('"Drop a small task": dated without a time, listed, and one Undo restores both', async () => {
    const id = await createTask({ title: 'Reply to Marco', due: { date: '2026-11-06', time: '10:00' } })
    const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45, title: 'Admin' })
    const r = await addTaskToSlot(sid, id)
    expect(r.error).toBeUndefined()
    expect((await db.tasks.get(id))!.due).toEqual({ date: WED })
    expect((await db.slots.get(sid))!.task_ids).toEqual([id])
    await undoBatch(r.entry!.id)
    expect((await db.tasks.get(id))!.due).toEqual({ date: '2026-11-06', time: '10:00' })
    expect((await db.slots.get(sid))!.task_ids).toEqual([])
  })

  it('"Move to tomorrow", resize, take out and delete', async () => {
    const ids = [await createTask({ title: 'a' }), await createTask({ title: 'b' })]
    const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
    for (const id of ids) await addTaskToSlot(sid, id)
    const tasks = byId(...(await db.tasks.toArray()))
    const [v] = slotsOnDate(await db.slots.toArray(), WED, tasks)
    const moved = await moveSlot(v, '2026-11-05', 540)
    expect(await db.slots.get(sid)).toMatchObject({ date: '2026-11-05', start: '09:00' })
    for (const id of ids) expect((await db.tasks.get(id))!.due).toEqual({ date: '2026-11-05' })
    await undoBatch(moved.entry!.id)
    expect(await db.slots.get(sid)).toMatchObject({ date: WED, start: '16:00' })
    for (const id of ids) expect((await db.tasks.get(id))!.due).toEqual({ date: WED })

    await resizeSlot((await db.slots.get(sid))!, 70)
    expect((await db.slots.get(sid))!.minutes).toBe(75)

    await takeOutOfSlot((await db.slots.get(sid))!, ids[0], { date: WED, time: '14:00' })
    expect((await db.slots.get(sid))!.task_ids).toEqual([ids[1]])
    expect((await db.tasks.get(ids[0]))!.due).toEqual({ date: WED, time: '14:00' })

    const del = await deleteSlot((await db.slots.get(sid))!)
    expect((await db.slots.get(sid))!.deleted_at).not.toBeNull()
    expect((await db.tasks.get(ids[1]))!.due).toEqual({ date: WED })
    await undoBatch(del.entry!.id)
    expect(await db.slots.get(sid)).toMatchObject({ deleted_at: null, task_ids: [ids[1]] })
  })
})

describe('placeChanges (fork: today-slot-rows D5)', () => {
  const slot = { id: 's', title: 'Admin', date: '2026-11-13', task_ids: ['a', 'b', 'c'], deleted_at: null } as unknown as Slot
  it('moves a task of the slot before another, as one patch', () => {
    const r = placeChanges(slot, { id: 'c', due: { date: '2026-11-13' } }, { date: '2026-11-13' }, [slot], true, 'a')
    expect('changes' in r && r.changes).toEqual([{ entity: 'slot', entityId: 's', patch: { task_ids: ['c', 'a', 'b'] } }])
  })
  it('puts a new task at its place, dating it to the slot\'s day', () => {
    const r = placeChanges(slot, { id: 'x', due: null }, null, [slot], true, 'b')
    expect('changes' in r && r.changes).toEqual([
      { entity: 'slot', entityId: 's', patch: { task_ids: ['a', 'x', 'b', 'c'] } },
      { entity: 'task', entityId: 'x', patch: { due: { date: '2026-11-13' } } },
    ])
  })
  it('at the end without a place; nothing when the place is where it is', () => {
    const end = placeChanges(slot, { id: 'a', due: { date: '2026-11-13' } }, { date: '2026-11-13' }, [slot], true, null)
    expect('changes' in end && end.changes[0].patch).toEqual({ task_ids: ['b', 'c', 'a'] })
    const same = placeChanges(slot, { id: 'a', due: { date: '2026-11-13' } }, { date: '2026-11-13' }, [slot], true, 'b')
    expect('changes' in same && same.changes).toEqual([])
  })
  it('refuses what adding refuses', () => {
    expect(placeChanges(slot, { id: 'x', due: { date: '2026-11-14' } }, { date: '2026-11-14' }, [slot], false, null)).toHaveProperty('error')
  })
})

// A habit instance in a slot (habit-times D4, RF5): its id sits in task_ids beside the tasks'.
describe('habit instances in a slot (habit-times D4)', () => {
  const record = (over: Partial<HabitInstance>): HabitInstance => ({ id: 'i1', series_id: 'h', date: WED, time: '09:00', moved_to: null, outcome: 'open', completed_at: null, created_at: 1, deleted_at: null, _clock: {}, ...over } as HabitInstance)

  it('a listed id that is no task is a candidate instance id; the slot counts an instance done only when its record is', () => {
    const s = slot({ task_ids: ['a', 'i1'] })
    const [v] = slotsOnDate([s], WED, byId(task({ id: 'a' })))
    expect(v.open.map((x) => x.id)).toEqual(['a'])
    expect(v.instanceIds).toEqual(['i1'])
    // Without its record the id is not counted (an unknown id, or a record not yet synced).
    expect(slotCount(v)).toBe('0 of 1 done')
    expect(slotCount(slotsOnDate([s], WED, byId(task({ id: 'a' })), [record({})])[0])).toBe('0 of 2 done')
    expect(slotCount(slotsOnDate([s], WED, byId(task({ id: 'a' })), [record({ outcome: 'done' })])[0])).toBe('1 of 2 done')
    // A record of another day (the slot moved) is not this slot's.
    expect(slotCount(slotsOnDate([s], WED, byId(task({ id: 'a' })), [record({ date: '2026-11-05', outcome: 'done' })])[0])).toBe('0 of 1 done')
  })

  it('an instance listed by two slots of the day is the first-created slot\'s', () => {
    const views = slotsOnDate([slot({ id: 'late', created_at: 20, task_ids: ['i1'] }), slot({ id: 'early', created_at: 10, start: '09:00', task_ids: ['i1'] })], WED, new Map())
    expect(views.find((v) => v.slot.id === 'early')!.instanceIds).toEqual(['i1'])
    expect(views.find((v) => v.slot.id === 'late')!.instanceIds).toEqual([])
  })

  describe('writes', () => {
    beforeEach(() => {
      useDatabase(`slot-instances-${Date.now()}-${n++}`)
      resetDeviceId()
    })

    it('adding writes an open record and lists its id, one Undo takes both back; taking out unlists it', async () => {
      const h = await createTask({ title: 'Stretch', due: { date: WED, time: '09:00' }, recurrence: 'every day' })
      await updateTask(h, { habit: true, habit_times: ['09:00', '16:30'] })
      const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
      const id = instanceId(h, WED, '09:00')
      const r = await addInstanceToSlot(sid, h, '09:00')
      expect(r.error).toBeUndefined()
      expect(await db.habitInstances.get(id)).toMatchObject({ series_id: h, date: WED, time: '09:00', outcome: 'open' })
      expect((await db.slots.get(sid))!.task_ids).toEqual([id])
      await undoBatch(r.entry!.id)
      expect((await db.slots.get(sid))!.task_ids).toEqual([])
      await addInstanceToSlot(sid, h, '09:00')
      await takeInstanceOutOfSlot(sid, id)
      expect((await db.slots.get(sid))!.task_ids).toEqual([])
      expect((await db.habitInstances.get(id))!.outcome).toBe('open')
    })

    it('an instance moved to a time on the grid leaves its slot, and one Undo puts it back', async () => {
      const { moveInstance } = await import('./habitInstanceActions')
      const h = await createTask({ title: 'Stretch', due: { date: WED, time: '09:00' }, recurrence: 'every day' })
      await updateTask(h, { habit: true, habit_times: ['09:00', '16:30'] })
      const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
      const id = instanceId(h, WED, '09:00')
      await addInstanceToSlot(sid, h, '09:00')
      const r = await moveInstance(h, '09:00', '11:00', { today: WED, now: Date.parse(`${WED}T08:00:00Z`) })
      expect((await db.slots.get(sid))!.task_ids).toEqual([])
      expect((await db.habitInstances.get(id))!.moved_to).toBe('11:00')
      await undoBatch(r!.entry!.id)
      expect((await db.slots.get(sid))!.task_ids).toEqual([id])
      expect((await db.habitInstances.get(id))!.moved_to ?? null).toBeNull()
    })

    it('an instance dropped out of its slot onto its own time leaves the slot, as one Undo', async () => {
      const { moveInstance } = await import('./habitInstanceActions')
      const h = await createTask({ title: 'Stretch', due: { date: WED, time: '09:00' }, recurrence: 'every day' })
      await updateTask(h, { habit: true, habit_times: ['09:00', '16:30'] })
      const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
      const id = instanceId(h, WED, '09:00')
      await addInstanceToSlot(sid, h, '09:00')
      const r = await moveInstance(h, '09:00', '09:00', { today: WED, now: Date.parse(`${WED}T08:00:00Z`) })
      expect((await db.slots.get(sid))!.task_ids).toEqual([])
      await undoBatch(r!.entry!.id)
      expect((await db.slots.get(sid))!.task_ids).toEqual([id])
      // Not in a slot, the same time is no step at all.
      await takeInstanceOutOfSlot(sid, id)
      expect(await moveInstance(h, '09:00', '09:00', { today: WED, now: Date.parse(`${WED}T08:00:00Z`) })).toBeNull()
    })

    it('an instance checked in elsewhere just before a move is written stays checked in and in its slot', async () => {
      const { moveInstance, checkInInstance } = await import('./habitInstanceActions')
      const h = await createTask({ title: 'Stretch', due: { date: WED, time: '09:00' }, recurrence: 'every day' })
      await updateTask(h, { habit: true, habit_times: ['09:00', '16:30'] })
      const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
      const id = instanceId(h, WED, '09:00')
      await addInstanceToSlot(sid, h, '09:00')
      const o = { today: WED, now: Date.parse(`${WED}T08:00:00Z`) }
      for (const to of ['10:00', '09:00']) {
        // The check-in lands after the move has read the instance, before its transaction.
        const real = db.transaction.bind(db) as (...a: unknown[]) => Promise<unknown>
        let once = true
        const spy = vi.spyOn(db, 'transaction').mockImplementation((async (...a: unknown[]) => {
          if (once) { once = false; spy.mockRestore(); await checkInInstance(h, '09:00', false, o) }
          return real(...a)
        }) as never)
        try { expect(await moveInstance(h, '09:00', to, o)).toBeNull() } finally { spy.mockRestore() }
        expect((await db.slots.get(sid))!.task_ids).toEqual([id])
        const rec = (await db.habitInstances.where('series_id').equals(h).toArray()).find((x) => x.date === WED && x.time === '09:00')!
        expect(rec).toMatchObject({ outcome: 'done', moved_to: null })
        await db.habitInstances.update(rec.id, { outcome: 'open', completed_at: null } as never)
      }
    })

    it('a slotted instance moved to a time inside its slot stays in it; outside, it leaves', async () => {
      const { moveInstance } = await import('./habitInstanceActions')
      const h = await createTask({ title: 'Stretch', due: { date: WED, time: '09:00' }, recurrence: 'every day' })
      await updateTask(h, { habit: true, habit_times: ['09:00', '18:00'] })
      const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
      const id = instanceId(h, WED, '09:00')
      await addInstanceToSlot(sid, h, '09:00')
      const o = { today: WED, now: Date.parse(`${WED}T08:00:00Z`) }
      await moveInstance(h, '09:00', '16:30', o)
      expect((await db.slots.get(sid))!.task_ids).toEqual([id])
      await moveInstance(h, '09:00', '10:00', o)
      expect((await db.slots.get(sid))!.task_ids).toEqual([])
    })

    it('a move that takes an instance out while an add to the slot is under way: the add never puts it back', async () => {
      const { moveInstance } = await import('./habitInstanceActions')
      const h = await createTask({ title: 'Stretch', due: { date: WED, time: '09:00' }, recurrence: 'every day' })
      await updateTask(h, { habit: true, habit_times: ['09:00', '18:00'] })
      const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
      const id = instanceId(h, WED, '09:00')
      await addInstanceToSlot(sid, h, '09:00')
      const c = await createTask({ title: 'C', due: { date: WED } })
      const o = { today: WED, now: Date.parse(`${WED}T08:00:00Z`) }
      const sharing = await import('./sharing')
      const real = sharing.membershipMap
      let move: Promise<unknown> = Promise.resolve()
      const lock = await import('./slotLock')
      const realLock = lock.withSlotLock
      let lockAsked = () => {}
      const lockSpy = vi.spyOn(lock, 'withSlotLock').mockImplementation((task) => { const p = realLock(task); lockAsked(); return p })
      const spy = vi.spyOn(sharing, 'membershipMap').mockImplementationOnce(async () => {
        // Either it waits for the slot lock the add holds, or (without one) it runs to the end.
        const asked = new Promise<void>((res) => { lockAsked = res })
        move = moveInstance(h, '09:00', '10:00', o)
        await Promise.race([move, asked])
        return real()
      })
      try {
        await addTaskToSlot(sid, c)
        await move
      } finally { spy.mockRestore(); lockSpy.mockRestore() }
      const ids = (await db.slots.get(sid))!.task_ids!
      expect(ids).not.toContain(id)
      expect(ids).toContain(c)
    })

    it("a move out of a slot whose order another tab stamped later still takes the instance out", async () => {
      const { moveInstance } = await import('./habitInstanceActions')
      const h = await createTask({ title: 'Stretch', due: { date: WED, time: '09:00' }, recurrence: 'every day' })
      await updateTask(h, { habit: true, habit_times: ['09:00', '18:00'] })
      const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
      const id = instanceId(h, WED, '09:00')
      await addInstanceToSlot(sid, h, '09:00')
      const later = Date.now() + 60_000
      const row = (await db.slots.get(sid))!
      await db.slots.update(sid, { _clock: { ...row._clock, task_ids: { ts: later, device: 'other-tab' } } } as never)
      await moveInstance(h, '09:00', '10:00', { today: WED, now: Date.parse(`${WED}T08:00:00Z`) })
      const now = (await db.slots.get(sid))!
      expect(now.task_ids).not.toContain(id)
      expect(now._clock!.task_ids!.ts).toBeGreaterThan(later)
    })

    it('a move from another device that lands before this one is written stands', async () => {
      const { moveInstance } = await import('./habitInstanceActions')
      const h = await createTask({ title: 'Stretch', due: { date: WED, time: '09:00' }, recurrence: 'every day' })
      await updateTask(h, { habit: true, habit_times: ['09:00', '18:00'] })
      const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
      const id = instanceId(h, WED, '09:00')
      await addInstanceToSlot(sid, h, '09:00')
      const o = { today: WED, now: Date.parse(`${WED}T08:00:00Z`) }
      // The other device's move, as sync writes it: the record, not through this device's slot lock.
      await moveInstance(h, '09:00', '16:15', o)
      const synced = (await db.habitInstances.where('series_id').equals(h).toArray()).find((x) => x.date === WED && x.time === '09:00')!
      await db.habitInstances.update(synced.id, { moved_to: null })
      const real = db.transaction.bind(db) as (...a: unknown[]) => Promise<unknown>
      let once = true
      const spy = vi.spyOn(db, 'transaction').mockImplementation((async (...a: unknown[]) => {
        if (once) { once = false; spy.mockRestore(); await db.habitInstances.put(synced) }
        return real(...a)
      }) as never)
      try { expect(await moveInstance(h, '09:00', '11:00', o)).toBeNull() } finally { spy.mockRestore() }
      const rec = (await db.habitInstances.where('series_id').equals(h).toArray()).find((x) => x.date === WED && x.time === '09:00')!
      expect(rec.moved_to).toBe('16:15')
      expect((await db.slots.get(sid))!.task_ids).toEqual([id])
    })

    it('a drag applies only its own move to the stored order: a reorder synced meanwhile stays', async () => {
      const { dropInSlot } = await import('./slots')
      const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
      await db.slots.update(sid, { task_ids: ['a', 'b', 'c', 'd'] })
      const rendered = ['a', 'b', 'c', 'd']
      await db.slots.update(sid, { task_ids: ['a', 'c', 'b', 'd'] }) // synced from another device
      await dropInSlot(sid, 'd', 'a', false, rendered)
      expect((await db.slots.get(sid))!.task_ids).toEqual(['d', 'a', 'c', 'b'])
      await dropInSlot(sid, 'a', 'b', true, rendered)
      expect((await db.slots.get(sid))!.task_ids).toEqual(['d', 'c', 'b', 'a'])
    })

    it('two quick steps down move a task two places, each against the order the last one stored', async () => {
      const { stepInSlot } = await import('./slots')
      const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
      await db.slots.update(sid, { task_ids: ['a', 'b', 'c'] })
      await stepInSlot(sid, 'a', 1, ['a', 'b', 'c'])
      await stepInSlot(sid, 'a', 1, ['a', 'b', 'c'])
      expect((await db.slots.get(sid))!.task_ids).toEqual(['b', 'c', 'a'])
    })

    it('on a phone with reminders, an instance moved out of its slot still republishes the reminders after the write', async () => {
      const { moveInstance } = await import('./habitInstanceActions')
      const publish = await import('./shellPublish')
      const Dexie = (await import('dexie')).default
      const at: { inTx: boolean; undo: number }[] = []
      const spy = vi.spyOn(publish, 'publishReminders').mockImplementation((async () => { at.push({ inTx: !!Dexie.currentTransaction, undo: await db.assistantUndo.count() }) }) as never)
      const { platform } = await import('./platform')
      const shellSpy = vi.spyOn(platform, 'shell').mockReturnValue({ bridge: 1, platform: 'ios', app: '1.5.0', capabilities: ['reminders'] } as never)
      try {
        const h = await createTask({ title: 'Stretch', due: { date: WED, time: '09:00' }, recurrence: 'every day' })
        await updateTask(h, { habit: true, habit_times: ['09:00', '16:30'] })
        const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
        await addInstanceToSlot(sid, h, '09:00')
        const r = await moveInstance(h, '09:00', '11:00', { today: WED, now: Date.parse(`${WED}T08:00:00Z`) })
        expect(r?.entry).toBeTruthy()
        expect((await db.slots.get(sid))!.task_ids).toEqual([])
        await vi.waitFor(() => expect(spy).toHaveBeenCalled())
        // Published once the move, the slot edit and the Undo entry have committed, outside the transaction.
        expect(at.at(-1)).toEqual({ inTx: false, undo: await db.assistantUndo.count() })
      } finally { shellSpy.mockRestore(); spy.mockRestore() }
    })

    it('a note synced while one is being saved is never overwritten by its Undo', async () => {
      const { saveSlotNote } = await import('./slots')
      const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
      const Dexie = (await import('dexie')).default
      const realGet = db.slots.get.bind(db.slots)
      let reads = 0, synced: Promise<unknown> = Promise.resolve()
      // The newer note lands as the save reads the clock it records for Undo.
      const spy = vi.spyOn(db.slots, 'get').mockImplementation((async (...args: Parameters<typeof realGet>) => {
        const out = await realGet(...args)
        if (++reads === 2) {
          synced = Dexie.ignoreTransaction(() => db.slots.update(sid, { note: 'Synced', _clock: { note: { ts: Date.now() + 60_000, device: 'other' } } } as never))
          if (!Dexie.currentTransaction) await synced
        }
        return out
      }) as never)
      let r
      try { r = await saveSlotNote(sid, 'Mine'); await synced } finally { spy.mockRestore() }
      expect((await db.slots.get(sid))!.note).toBe('Synced')
      if (r?.entry) await undoBatch(r.entry.id)
      expect((await db.slots.get(sid))!.note).toBe('Synced')
    })

    it('a reorder never drops a task a sync adds while it is being written', async () => {
      const { dropInSlot } = await import('./slots')
      const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
      await db.slots.update(sid, { task_ids: ['a', 'b', 'c'] })
      const reorder = dropInSlot(sid, 'b', 'a', false, ['a', 'b', 'c'])
      const synced = db.slots.update(sid, { task_ids: ['a', 'b', 'c', 'd'] })
      await Promise.all([reorder, synced])
      expect((await db.slots.get(sid))!.task_ids).toContain('d')
    })

    it('a habit without instances, or a time it does not have, is not slotted', async () => {
      const h = await createTask({ title: 'Read', due: { date: WED, time: '09:00' }, recurrence: 'every day' })
      await updateTask(h, { habit: true })
      const { id: sid } = await createSlot({ date: WED, start: '16:00', minutes: 45 })
      expect((await addInstanceToSlot(sid, h, '09:00')).entry).toBeNull()
      await updateTask(h, { habit_times: ['09:00', '16:30'] })
      expect((await addInstanceToSlot(sid, h, '12:00')).entry).toBeNull()
      expect((await db.slots.get(sid))!.task_ids).toEqual([])
    })
  })
})

describe('dropInSlot (fork: slot-dialog)', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
    resetDeviceId()
  })

  it('moves the dragged id among the shown ones, keeping hidden and newer ones where they stand', async () => {
    const { createSlot, dropInSlot } = await import('./slots')
    const { id } = await createSlot({ date: '2026-10-14', start: '16:00', minutes: 60, title: 'Admin' })
    await db.slots.update(id, { task_ids: ['a', 'hidden', 'b'] })
    await dropInSlot(id, 'b', 'a', false, ['a', 'b'])
    expect((await db.slots.get(id))?.task_ids).toEqual(['b', 'hidden', 'a'])
    // An id added since the dialog drew keeps its place; a drop on one removed since does nothing.
    await db.slots.update(id, { task_ids: ['b', 'hidden', 'a', 'new'] })
    await dropInSlot(id, 'a', 'gone', false, ['gone', 'a', 'b'])
    expect((await db.slots.get(id))?.task_ids).toEqual(['b', 'hidden', 'a', 'new'])
    await dropInSlot(id, 'a', 'b', false, ['a', 'b'])
    expect((await db.slots.get(id))?.task_ids).toEqual(['a', 'hidden', 'b', 'new'])
  })

  it('a note is limited in code points as the server counts them: 4,000 emoji are kept whole, never split in a pair', async () => {
    const { createSlot, saveSlotNote, clipSlotNote, MAX_SLOT_NOTE } = await import('./slots')
    const { id } = await createSlot({ date: '2026-10-14', start: '16:00', minutes: 60, title: 'Admin' })
    const full = '🌴'.repeat(MAX_SLOT_NOTE)
    await saveSlotNote(id, full)
    expect((await db.slots.get(id))!.note).toBe(full)
    const over = clipSlotNote(full + '🌴')
    expect([...over].length).toBe(MAX_SLOT_NOTE)
    expect(over).toBe(full)
  })

  it("a note saved after another tab's later-stamped save still lands, stamped after it", async () => {
    const { createSlot, saveSlotNote } = await import('./slots')
    const { id } = await createSlot({ date: '2026-10-14', start: '16:00', minutes: 60, title: 'Admin' })
    const later = Date.now() + 60_000
    const row = (await db.slots.get(id))!
    await db.slots.update(id, { note: 'From the other tab', _clock: { ...row._clock, note: { ts: later, device: 'other-tab' } } } as never)
    const r = await saveSlotNote(id, 'Bring the folder')
    expect((await db.slots.get(id))!.note).toBe('Bring the folder')
    expect(r.clock!).toBeGreaterThan(later)
  })

  it("an Undo of a note save stamped ahead of this tab's clock still puts the old note back", async () => {
    const { createSlot, saveSlotNote } = await import('./slots')
    const { undoBatch } = await import('./undo')
    const { id } = await createSlot({ date: '2026-10-14', start: '16:00', minutes: 60, title: 'Admin' })
    await saveSlotNote(id, 'Before')
    const r = await saveSlotNote(id, 'Bring the folder')
    // The save's clock is ahead of this tab's (written by another tab whose clock runs ahead).
    const ahead = { ts: Date.now() + 60_000, device: 'other-tab' }
    const row = (await db.slots.get(id))!
    await db.slots.update(id, { _clock: { ...row._clock, note: ahead } } as never)
    const entry = (await db.assistantUndo.get(r.entry!.id))!
    await db.assistantUndo.update(entry.id, { clocks: entry.clocks.map((c) => (c.field === 'note' ? { ...c, ...ahead } : c)) })
    const res = await undoBatch(entry.id)
    expect(res.skipped).toEqual([])
    expect((await db.slots.get(id))!.note).toBe('Before')
    expect((await db.slots.get(id))!._clock!.note!.ts).toBeGreaterThan(ahead.ts)
  })

  it('a note synced just after an Undo commits is not taken for its own: Redo skips it', async () => {
    const { createSlot, saveSlotNote } = await import('./slots')
    const { undoBatch, redoBatch } = await import('./undo')
    const { id } = await createSlot({ date: '2026-10-14', start: '16:00', minutes: 60, title: 'Admin' })
    const r = await saveSlotNote(id, 'Bring the folder')
    const real = db.transaction.bind(db) as (...a: unknown[]) => Promise<unknown>
    let synced = false
    // The first transaction Undo opens to write: once it commits, another device's newer note lands.
    const spy = vi.spyOn(db, 'transaction').mockImplementation(((...args: unknown[]) => {
      if (synced) return real(...args)
      synced = true
      return real(...args).then(async (v) => {
        const clock = (await db.slots.get(id))!._clock
        await db.slots.update(id, { note: 'From the phone', _clock: { ...clock, note: { ts: clock!.note!.ts + 1, device: 'phone' } } } as never)
        return v
      })
    }) as never)
    try { await undoBatch(r.entry!.id) } finally { spy.mockRestore() }
    expect((await db.slots.get(id))!.note).toBe('From the phone')
    const res = await redoBatch(r.entry!.id)
    expect((await db.slots.get(id))!.note).toBe('From the phone')
    expect(res.skipped.length).toBe(1)
  })

  it('an Undo of a note save keeps a note synced between its check and its write', async () => {
    const { createSlot, saveSlotNote } = await import('./slots')
    const { undoBatch } = await import('./undo')
    const { id } = await createSlot({ date: '2026-10-14', start: '16:00', minutes: 60, title: 'Admin' })
    const r = await saveSlotNote(id, 'Bring the folder')
    const clock = (await db.slots.get(id))!._clock
    const real = db.transaction.bind(db)
    let synced = false
    // The first transaction Undo opens to write: just before it, another device's newer note lands.
    const spy = vi.spyOn(db, 'transaction').mockImplementation(((...args: unknown[]) => {
      if (!synced) {
        synced = true
        return db.slots.update(id, { note: 'From the phone', _clock: { ...clock, note: { ts: clock.note!.ts + 1, device: 'phone' } } } as never)
          .then(() => (real as (...a: unknown[]) => unknown)(...args))
      }
      return (real as (...a: unknown[]) => unknown)(...args)
    }) as never)
    let res
    try { res = await undoBatch(r.entry!.id) } finally { spy.mockRestore() }
    expect((await db.slots.get(id))!.note).toBe('From the phone')
    expect(res.skipped.length).toBe(1)
  })

  it("a reorder after another tab's later-stamped order still lands, stamped after it", async () => {
    const { createSlot, dropInSlot } = await import('./slots')
    const { id } = await createSlot({ date: '2026-10-14', start: '16:00', minutes: 60, title: 'Admin' })
    const later = Date.now() + 60_000
    const row = (await db.slots.get(id))!
    await db.slots.update(id, { task_ids: ['a', 'b'], _clock: { ...row._clock, task_ids: { ts: later, device: 'other-tab' } } } as never)
    await dropInSlot(id, 'b', 'a', false, ['a', 'b'])
    const now = (await db.slots.get(id))!
    expect(now.task_ids).toEqual(['b', 'a'])
    expect(now._clock!.task_ids!.ts).toBeGreaterThan(later)
  })

  it("an Undo of a reorder while an add has read the list: what it reports is what the list holds", async () => {
    const { createSlot, dropInSlot } = await import('./slots')
    const { undoBatch } = await import('./undo')
    const a = await createTask({ title: 'A', due: { date: '2026-10-14' } })
    const b = await createTask({ title: 'B', due: { date: '2026-10-14' } })
    const c = await createTask({ title: 'C', due: { date: '2026-10-14' } })
    const { id } = await createSlot({ date: '2026-10-14', start: '16:00', minutes: 60, title: 'Admin' })
    await db.slots.update(id, { task_ids: [a, b] })
    const r = await dropInSlot(id, b, a, false, [a, b])
    const sharing = await import('./sharing')
    const real = sharing.membershipMap
    let undo: Promise<{ skipped: string[] }> = Promise.resolve({ skipped: [] })
    const lock = await import('./slotLock')
    const realLock = lock.withSlotLock
    let lockAsked = () => {}
    const lockSpy = vi.spyOn(lock, 'withSlotLock').mockImplementation((task) => { const p = realLock(task); lockAsked(); return p })
    const spy = vi.spyOn(sharing, 'membershipMap').mockImplementationOnce(async () => {
      // Either it waits for the slot lock the add holds, or (without one) it runs to the end.
      const asked = new Promise<void>((res) => { lockAsked = res })
      undo = undoBatch(r.entry!.id)
      await Promise.race([undo, asked])
      return real()
    })
    let res: { skipped: string[] }
    try {
      await addTaskToSlot(id, c)
      res = await undo
    } finally { spy.mockRestore(); lockSpy.mockRestore() }
    const ids = (await db.slots.get(id))!.task_ids!
    expect(ids).toContain(c)
    // Restored (A before B), or kept as the add left it and named as skipped: never "undone" over a stale list.
    if (res.skipped.length === 0) expect(ids.indexOf(a)).toBeLessThan(ids.indexOf(b))
    else expect(ids.indexOf(b)).toBeLessThan(ids.indexOf(a))
  })

  it('a reorder and an add at once both stand: neither writes back the list it read over the other', async () => {
    const { createSlot, dropInSlot } = await import('./slots')
    const a = await createTask({ title: 'A', due: { date: '2026-10-14' } })
    const b = await createTask({ title: 'B', due: { date: '2026-10-14' } })
    const c = await createTask({ title: 'C', due: { date: '2026-10-14' } })
    const { id } = await createSlot({ date: '2026-10-14', start: '16:00', minutes: 60, title: 'Admin' })
    await db.slots.update(id, { task_ids: [a, b] })
    // The reorder starts while the add has read the list and has not written it yet.
    const sharing = await import('./sharing')
    const real = sharing.membershipMap
    let drop: Promise<unknown> = Promise.resolve()
    const lock = await import('./slotLock')
      const realLock = lock.withSlotLock
      let lockAsked = () => {}
      const lockSpy = vi.spyOn(lock, 'withSlotLock').mockImplementation((task) => { const p = realLock(task); lockAsked(); return p })
      const spy = vi.spyOn(sharing, 'membershipMap').mockImplementationOnce(async () => {
      // Either it waits for the slot lock the add holds, or (without one) it runs to the end.
      const asked = new Promise<void>((res) => { lockAsked = res })
      drop = dropInSlot(id, b, a, false, [a, b])
      await Promise.race([drop, asked])
      return real()
    })
    try {
      await addTaskToSlot(id, c)
      await drop
    } finally { spy.mockRestore(); lockSpy.mockRestore() }
    const ids = (await db.slots.get(id))!.task_ids!
    expect(ids.indexOf(b)).toBeLessThan(ids.indexOf(a))
    expect(ids).toContain(c)
  })
})
