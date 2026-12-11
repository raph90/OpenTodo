// @vitest-environment happy-dom
// Slot rows in Today and Upcoming (fork: today-slot-rows): while the list follows the clock a
// calendar slot is one row at its start, its tasks gathered under it in the slot's order.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { setDateTime } from '../lib/dates'
import { setListDisplay } from '../lib/listDisplay'
import { createTask, resetDeviceId, updateTask } from '../lib/ops'
import { instanceId } from '../lib/habitInstances'
import { addInstanceToSlot, addTaskToSlot, createSlot } from '../lib/slots'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { click, key, render, waitFor } from '../ui/test-utils'
import { GroupBarContext } from '../ui'
import { resetCollapsedGroups } from './collapsedGroups'
import { resetPanel } from './panel'
import { navigate } from './router'
import { TaskListView } from './TaskListView'
import { applySlotDrop } from './task-list/slotDrop'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 7, 0)) // Wednesday 11 November 2026, 07:00
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  resetCollapsedGroups()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

/** A slot on `date` at `start` holding `tasks`, in that order. */
async function slot(title: string, date: string, start: string, minutes: number, tasks: string[]): Promise<string> {
  const { id } = await createSlot({ title, date, start, minutes })
  for (const x of tasks) await addTaskToSlot(id, x)
  return id
}

async function habit(title: string, due: { date: string; time?: string }): Promise<string> {
  const id = await createTask({ title, due, recurrence: 'every day' })
  await updateTask(id, { habit: true })
  return id
}

const drawn = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].map((el) => el.dataset.taskId ?? el.dataset.entryKey)

it('Today shows a slot as one row with its tasks under it, in its order', async () => {
  const b = await createTask({ title: 'Second', due: { date: '2026-11-11' } })
  const a = await createTask({ title: 'First', due: { date: '2026-11-11' } })
  const other = await createTask({ title: 'Loose', due: { date: '2026-11-11', time: '09:00' } })
  const id = await slot('Admin', '2026-11-11', '16:00', 45, [a, b])
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  const head = () => document.querySelector<HTMLElement>(`[data-entry-key="slot:${id}"]`)
  await waitFor(() => !!head(), 'the slot row')
  expect(drawn('[data-entry-key^="slot:"], [data-task-id]')).toEqual([other, `slot:${id}`, a, b])
  await r.unmount()
})

it('Upcoming gathers a later day\'s slot in that day only', async () => {
  const a = await createTask({ title: 'First', due: { date: '2026-11-12' } })
  const loose = await createTask({ title: 'Loose', due: { date: '2026-11-12', time: '17:00' } })
  const b = await createTask({ title: 'Second', due: { date: '2026-11-12' } })
  const id = await slot('Admin', '2026-11-12', '10:00', 60, [b, a])
  await updateTask(loose, { priority: 1 })
  navigate({ view: 'upcoming' })
  const r = await render(<TaskListView route={{ view: 'upcoming' }} />)
  await waitFor(() => !!document.querySelector(`[data-entry-key="slot:${id}"]`), 'the slot row')
  expect(drawn('[data-entry-key^="slot:"], [data-task-id]')).toEqual([`slot:${id}`, b, a, loose])
  await r.unmount()
})

it('a layout that does not follow the clock keeps one row per task and no slot row', async () => {
  const a = await createTask({ title: 'First', due: { date: '2026-11-11' } })
  const b = await createTask({ title: 'Second', due: { date: '2026-11-11' } })
  await slot('Admin', '2026-11-11', '16:00', 45, [a, b])
  await setListDisplay({ kind: 'today' }, { sortBy: 'priority' })
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  await waitFor(() => !!document.querySelector(`[data-task-id="${a}"]`) && !!document.querySelector(`[data-task-id="${b}"]`), 'both rows')
  expect(document.querySelector('[data-entry-key^="slot:"]')).toBeNull()
  expect(document.querySelector('[data-in-slot]')).toBeNull()
  await r.unmount()
})

it('the slot row shows its time and progress, folds its tasks away and remembers it, and opens the slot', async () => {
  const a = await createTask({ title: 'First', due: { date: '2026-11-11' } })
  const id = await slot('Admin', '2026-11-11', '16:00', 45, [a])
  navigate({ view: 'today' })
  let r = await render(<TaskListView route={{ view: 'today' }} />)
  const head = () => document.querySelector<HTMLElement>(`[data-entry-key="slot:${id}"]`)
  await waitFor(() => !!head() && !!document.querySelector(`[data-task-id="${a}"]`), 'the slot row')
  expect(head()!.textContent).toContain('Admin')
  expect(head()!.textContent).toContain('16:00')
  expect(head()!.textContent).toContain('16:45')
  expect(head()!.textContent).toContain('0 of 1 done')
  const row = document.querySelector<HTMLElement>(`[data-task-id="${a}"]`)!
  expect(row.hasAttribute('data-in-slot')).toBe(true)
  expect(row.querySelector('[data-row-time]')?.textContent ?? '').not.toContain('16:00')
  await click(head()!.querySelector<HTMLElement>('[data-slot-fold]')!)
  await waitFor(() => !document.querySelector(`[data-task-id="${a}"]`), 'folded')
  await r.unmount()
  r = await render(<TaskListView route={{ view: 'today' }} />)
  await waitFor(() => !!head(), 'the slot row again')
  expect(document.querySelector(`[data-task-id="${a}"]`)).toBeNull()
  await click(head()!.querySelector<HTMLElement>('[data-slot-fold]')!)
  await waitFor(() => !!document.querySelector(`[data-task-id="${a}"]`), 'open again')
  await click(head()!.querySelector<HTMLElement>('[data-entry-open]')!)
  await waitFor(() => !!document.querySelector(`[data-slot-details="${id}"]`), 'the slot popover')
  await r.unmount()
})

it('an empty slot still has its row, "0 of 0"', async () => {
  const late = await createTask({ title: 'Late', due: { date: '2026-11-11', time: '18:00' } })
  const id = await slot('Admin', '2026-11-11', '16:00', 45, [])
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  await waitFor(() => !!document.querySelector(`[data-entry-key="slot:${id}"]`) && !!document.querySelector(`[data-task-id="${late}"]`), 'the slot row')
  expect(document.querySelector(`[data-entry-key="slot:${id}"]`)!.textContent).toContain('0 of 0')
  expect(drawn('[data-entry-key^="slot:"], [data-task-id]')).toEqual([`slot:${id}`, late])
  await r.unmount()
})

it('a habit before the slot is drawn before the slot row, never between it and its tasks', async () => {
  const a = await createTask({ title: 'First', due: { date: '2026-11-11' } })
  const stretch = await habit('Stretch', { date: '2026-11-11', time: '15:30' })
  const id = await slot('Admin', '2026-11-11', '16:00', 45, [a])
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  await waitFor(() => !!document.querySelector(`[data-entry-key="slot:${id}"]`) && !!document.querySelector(`[data-entry-key="habit:${stretch}"]`), 'both entries')
  expect(drawn('[data-entry-key], [data-task-id]')).toEqual([`habit:${stretch}`, `slot:${id}`, a])
  await r.unmount()
})

it('on the phone screens the slot row is a phone row and its tasks are indented', async () => {
  const a = await createTask({ title: 'First', due: { date: '2026-11-11' } })
  const id = await slot('Admin', '2026-11-11', '16:00', 45, [a])
  navigate({ view: 'today' })
  const r = await render(<GroupBarContext value={false}><TaskListView route={{ view: 'today' }} /></GroupBarContext>)
  const head = () => document.querySelector<HTMLElement>(`[data-entry-key="slot:${id}"]`)
  await waitFor(() => !!head() && !!document.querySelector(`[data-task-id="${a}"]`), 'the slot and its task')
  expect(head()!.hasAttribute('data-phone-row')).toBe(true)
  expect(head()!.hasAttribute('data-task-id')).toBe(false)
  expect(head()!.querySelector('[data-slot-fold]')).not.toBeNull()
  await r.unmount()
})

it('drops write the slot: join at a place, reorder, leave keeping the date; each one Undo', async () => {
  const [a, b, x] = [await createTask({ title: 'A', due: { date: '2026-11-11' } }), await createTask({ title: 'B', due: { date: '2026-11-11' } }), await createTask({ title: 'X' })]
  const id = await slot('Admin', '2026-11-11', '16:00', 45, [a, b])
  const list = async () => (await db.slots.get(id))!.task_ids
  expect(await applySlotDrop(x, { slot: id, before: b })).toBe(x)
  expect(await list()).toEqual([a, x, b])
  expect((await db.tasks.get(x))!.due).toEqual({ date: '2026-11-11' })
  expect(await applySlotDrop(b, { slot: id, before: a })).toBe(b)
  expect(await list()).toEqual([b, a, x])
  expect(await applySlotDrop(a, { leave: id })).toBe(a)
  expect(await list()).toEqual([b, x])
  expect((await db.tasks.get(a))!.due).toEqual({ date: '2026-11-11' })
})

it("with day parts, a slot and its tasks go in its start's part even when that part has no tasks of its own", async () => {
  await db.userPrefs.put({ id: USER_PREFS_ID, day_parts: 'on' } as never)
  const a = await createTask({ title: 'Late one', due: { date: '2026-11-11' } })
  await updateTask(a, { evening: true })
  const id = await slot('Admin', '2026-11-11', '16:00', 45, [a])
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  const head = () => document.querySelector<HTMLElement>(`[data-entry-key="slot:${id}"]`)
  await waitFor(() => !!head() && !!document.querySelector(`[data-task-id="${a}"]`), 'the slot row')
  expect(head()!.closest('[data-group]')?.getAttribute('data-group')).toBe('afternoon')
  expect(document.querySelector(`[data-task-id="${a}"]`)!.closest('[data-group]')?.getAttribute('data-group')).toBe('afternoon')
  await r.unmount()
})

it('an empty slot of today shows when only Earlier is listed', async () => {
  await db.userPrefs.put({ id: USER_PREFS_ID, day_parts: 'on' } as never)
  const old = await createTask({ title: 'Overdue', due: { date: '2026-11-09' } })
  const id = await slot('Admin', '2026-11-11', '16:00', 45, [])
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  await waitFor(() => !!document.querySelector(`[data-task-id="${old}"]`), 'the overdue task')
  await waitFor(() => !!document.querySelector(`[data-entry-key="slot:${id}"]`), 'the empty slot row')
  await r.unmount()
})

it('the keyboard steps over a folded slot\'s tasks', async () => {
  const early = await createTask({ title: 'Early', due: { date: '2026-11-11', time: '09:00' } })
  const a = await createTask({ title: 'In the slot', due: { date: '2026-11-11' } })
  const late = await createTask({ title: 'Late', due: { date: '2026-11-11', time: '18:00' } })
  const id = await slot('Admin', '2026-11-11', '16:00', 45, [a])
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  const head = () => document.querySelector<HTMLElement>(`[data-entry-key="slot:${id}"]`)
  await waitFor(() => !!head() && !!document.querySelector(`[data-task-id="${late}"]`), 'the rows')
  await click(head()!.querySelector<HTMLElement>('[data-slot-fold]')!)
  await waitFor(() => !document.querySelector(`[data-task-id="${a}"]`), 'folded')
  const current = () => document.querySelector<HTMLElement>('[data-task-id][aria-current]')?.dataset.taskId
  await key(document.body, 'j')
  await waitFor(() => current() === early, 'the first row')
  await key(document.body, 'j')
  await waitFor(() => current() === late, 'past the folded slot')
  await r.unmount()
})

// Habits join a slot by their time (fork: habits-in-slots): nothing is stored, the row only moves.
it('a habit whose time falls inside a slot is drawn under the slot row, before its tasks, and folds with them', async () => {
  const a = await createTask({ title: 'First', due: { date: '2026-11-11' } })
  const loose = await createTask({ title: 'Loose', due: { date: '2026-11-11', time: '09:00' } })
  const inside = await habit('Stretch', { date: '2026-11-11', time: '16:30' })
  const after = await habit('Read', { date: '2026-11-11', time: '16:45' })
  const id = await slot('Admin', '2026-11-11', '16:00', 45, [a])
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  const head = () => document.querySelector<HTMLElement>(`[data-entry-key="slot:${id}"]`)
  const row = () => document.querySelector<HTMLElement>(`[data-entry-key="habit:${inside}"]`)
  await waitFor(() => !!head() && !!row() && !!document.querySelector(`[data-entry-key="habit:${after}"]`), 'the entries')
  // The slot ends at 16:45: a habit at its end stands after it.
  expect(drawn('[data-entry-key], [data-task-id]')).toEqual([loose, `slot:${id}`, `habit:${inside}`, a, `habit:${after}`])
  expect(row()!.hasAttribute('data-in-slot')).toBe(true)
  expect(document.querySelector(`[data-entry-key="habit:${after}"]`)!.hasAttribute('data-in-slot')).toBe(false)
  await click(head()!.querySelector<HTMLElement>('[data-slot-fold]')!)
  await waitFor(() => !row() && !document.querySelector(`[data-task-id="${a}"]`), 'folded')
  expect(document.querySelector(`[data-entry-key="habit:${after}"]`)).not.toBeNull()
  await r.unmount()
})

it('a habit just after a slot starts joins it', async () => {
  const a = await createTask({ title: 'First', due: { date: '2026-11-11' } })
  const inside = await habit('Stretch', { date: '2026-11-11', time: '16:10' })
  const id = await slot('Admin', '2026-11-11', '16:00', 45, [a])
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  await waitFor(() => !!document.querySelector(`[data-entry-key="habit:${inside}"]`), 'the habit')
  expect(drawn('[data-entry-key], [data-task-id]')).toEqual([`slot:${id}`, `habit:${inside}`, a])
  await r.unmount()
})

it('on the phone screens a habit in a slot is indented as the slot\'s tasks are', async () => {
  const a = await createTask({ title: 'First', due: { date: '2026-11-11' } })
  const inside = await habit('Stretch', { date: '2026-11-11', time: '16:30' })
  await slot('Admin', '2026-11-11', '16:00', 45, [a])
  navigate({ view: 'today' })
  const r = await render(<GroupBarContext value={false}><TaskListView route={{ view: 'today' }} /></GroupBarContext>)
  const row = () => document.querySelector<HTMLElement>(`[data-entry-key="habit:${inside}"]`)
  await waitFor(() => !!row(), 'the habit')
  expect(row()!.hasAttribute('data-in-slot')).toBe(true)
  expect(row()!.style.paddingInlineStart).not.toBe('')
  await r.unmount()
})

// A habit instance put in a slot (habit-times D4): drawn under that slot whatever its time, and checked in there.
it('an instance put in a slot is drawn under it, and checking it in there writes that instance done', async () => {
  const a = await createTask({ title: 'First', due: { date: '2026-11-11' } })
  const h = await habit('Stretch', { date: '2026-11-11', time: '09:00' })
  await updateTask(h, { habit_times: ['09:00', '16:30'] })
  const id = await slot('Admin', '2026-11-11', '16:00', 45, [a])
  expect((await addInstanceToSlot(id, h, '09:00')).error).toBeUndefined()
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  const head = () => document.querySelector<HTMLElement>(`[data-entry-key="slot:${id}"]`)
  const row = () => document.querySelector<HTMLElement>(`[data-entry-key="habit:${h}@09:00"]`)
  await waitFor(() => !!head() && !!row(), 'the slot and the instance')
  expect(row()!.hasAttribute('data-in-slot')).toBe(true)
  // Both instances stand under the slot: 09:00 by its place, 16:30 by its time.
  expect(drawn('[data-entry-key], [data-task-id]')).toEqual([`slot:${id}`, `habit:${h}@09:00`, `habit:${h}@16:30`, a])
  expect(head()!.textContent).toContain('0 of 2 done')
  await click(row()!.querySelector<HTMLElement>('[data-entry-check]')!)
  await waitFor(() => !row(), 'the checked instance leaves the list')
  expect((await db.habitInstances.get(instanceId(h, '2026-11-11', '09:00')))!.outcome).toBe('done')
  await waitFor(() => head()!.textContent!.includes('1 of 2 done'), 'the slot counts it')
  await r.unmount()
})

// The non-drag way (accessibility-aa D3): the instance row's menu puts it in a slot and takes it out again.
it('an instance row\'s menu puts it in a slot and takes it out, without dragging', async () => {
  const h = await habit('Stretch', { date: '2026-11-11', time: '09:00' })
  await updateTask(h, { habit_times: ['09:00', '16:30'] })
  const id = await slot('Admin', '2026-11-11', '17:00', 45, [])
  const key = instanceId(h, '2026-11-11', '09:00')
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  const row = () => document.querySelector<HTMLElement>(`[data-entry-key="habit:${h}@09:00"]`)
  const item = (a: string) => document.querySelector<HTMLElement>(`[data-occurrence-action="${a}"]`)
  await waitFor(() => !!row(), 'the instance row')
  await act(async () => { row()!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })) })
  await waitFor(() => !!item('slot-in'), 'Put in the slot')
  await click(item('slot-in')!)
  await waitFor(async () => (await db.slots.get(id))!.task_ids.includes(key), 'the instance in the slot')
  await waitFor(() => row()!.hasAttribute('data-in-slot'), 'drawn under the slot')
  await act(async () => { row()!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })) })
  await waitFor(() => !!item('slot-out'), 'Take out of the slot')
  await click(item('slot-out')!)
  await waitFor(async () => !(await db.slots.get(id))!.task_ids.includes(key), 'the instance out of the slot')
  await r.unmount()
})
