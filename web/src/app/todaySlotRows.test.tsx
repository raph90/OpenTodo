// @vitest-environment happy-dom
// Slot rows in Today and Upcoming (fork: today-slot-rows): while the list follows the clock a
// calendar slot is one row at its start, its tasks gathered under it in the slot's order.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { setDateTime } from '../lib/dates'
import { setListDisplay } from '../lib/listDisplay'
import { createTask, resetDeviceId, updateTask } from '../lib/ops'
import { addTaskToSlot, createSlot } from '../lib/slots'
import { render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { navigate } from './router'
import { TaskListView } from './TaskListView'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 7, 0)) // Wednesday 11 November 2026, 07:00
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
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
