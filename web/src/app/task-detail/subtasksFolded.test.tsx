// @vitest-environment happy-dom
// A task's Subtasks fold what is not to do now (OpenSpec change subtasks-completed): completed
// subtasks fall to the bottom under Show completed, and with One at a time the steps after the
// current one wait under Show later. Both are off by default and kept on the device.
import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { db } from '../../lib/db'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import type { Task } from '../../lib/types'
import { click, key, render, waitFor } from '../../ui/test-utils'
import { Subtasks } from './Subtasks'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
})

const get = async (id: string) => (await db.tasks.get(id)) as Task
async function parentWith(titles: string[]) {
  const parent = await createTask({ title: 'Paint the doghouse' })
  for (const title of titles) await createTask({ title, parent_id: parent })
  return parent
}
const kids = async (parent: string) => (await db.tasks.where('parent_id').equals(parent).toArray()).sort((a, b) => a.position - b.position)
const view = async (id: string) => render(<Subtasks task={await get(id)} items={await kids(id)} progress={{ done: 0, total: 0 }} readOnly={false} boxed onToggle={() => {}} />)
const rows = () => [...document.querySelectorAll<HTMLElement>('[data-subtask-row]')].map((li) => li.getAttribute('data-subtask-row'))

it('completed subtasks fall to the bottom, hidden until Show completed, which this device remembers', async () => {
  const parent = await parentWith(['Sand', 'Prime', 'Paint'])
  const [sand, prime, paint] = (await kids(parent)).map((k) => k.id)
  await updateTask(sand, { completed_at: Date.now() })
  const r = await view(parent)
  await waitFor(() => rows().length === 2, 'the open subtasks')
  expect(rows()).toEqual([prime, paint])
  const toggle = () => document.querySelector<HTMLButtonElement>('[data-subtasks-completed-toggle]')!
  expect(toggle().textContent).toBe('Show completed 1')
  expect(toggle().getAttribute('aria-expanded')).toBe('false')
  await click(toggle())
  await waitFor(() => rows().length === 3, 'the completed one shown')
  expect(rows()).toEqual([prime, paint, sand])
  expect(toggle().textContent).toBe('Hide completed 1')
  await r.unmount()
  const again = await view(parent)
  await waitFor(() => rows().length === 3, 'still shown')
  await again.unmount()
})

it('with One at a time, the steps after the current one wait under Show later', async () => {
  const parent = await parentWith(['Step 1', 'Step 2', 'Step 3'])
  await updateTask(parent, { flow_mode: 'sequential' })
  const [one, two, three] = (await kids(parent)).map((k) => k.id)
  const r = await view(parent)
  await waitFor(() => rows().length === 1, 'the current step alone')
  expect(rows()).toEqual([one])
  const toggle = () => document.querySelector<HTMLButtonElement>('[data-subtasks-later-toggle]')!
  expect(toggle().textContent).toBe('Show later 2')
  await click(toggle())
  await waitFor(() => rows().length === 3, 'the later steps shown, dimmed')
  expect(rows()).toEqual([one, two, three])
  expect(document.querySelectorAll('[data-waits]')).toHaveLength(2)
  await r.unmount()
  // In any order, nothing waits and nothing folds.
  localStorage.clear()
  await updateTask(parent, { flow_mode: '' })
  const any = await view(parent)
  await waitFor(() => rows().length === 3, 'every step')
  expect(document.querySelector('[data-subtasks-later-toggle]')).toBeNull()
  await any.unmount()
})

it('keeps keyboard focus in the list when a subtask is ticked and its row moves (PR 165 review)', async () => {
  const parent = await parentWith(['Sand', 'Prime'])
  const [sand, prime] = (await kids(parent)).map((k) => k.id)
  const props = async () => ({ task: await get(parent), items: await kids(parent), progress: { done: 0, total: 0 }, readOnly: false, boxed: true })
  let r: Awaited<ReturnType<typeof render>>
  const onToggle = async (c: Task) => {
    await updateTask(c.id, { completed_at: c.completed_at ? null : Date.now() })
    await r.rerender(<Subtasks {...await props()} onToggle={onToggle} />)
  }
  r = await render(<Subtasks {...await props()} onToggle={onToggle} />)
  const check = (id: string) => document.querySelector<HTMLButtonElement>(`[data-subtask-row="${id}"] > button[aria-pressed]`)!
  await waitFor(() => !!check(sand), 'the rows')
  check(sand).focus()
  await click(check(sand))
  // Sand folds away: focus goes to Prime, now in its place.
  await waitFor(() => document.activeElement === check(prime), 'focus on the next subtask')
  await click(check(prime))
  // No open subtask left: focus goes to Show completed.
  await waitFor(() => document.activeElement === document.querySelector('[data-subtasks-completed-toggle]'), 'focus on Show completed')
  await r.unmount()
})

it('keeps keyboard focus when the current step moves down behind Show later (PR 165 review)', async () => {
  const parent = await parentWith(['Step 1', 'Step 2', 'Step 3'])
  await updateTask(parent, { flow_mode: 'sequential' })
  const [one, two] = (await kids(parent)).map((k) => k.id)
  const props = async () => ({ task: await get(parent), items: await kids(parent), progress: { done: 0, total: 0 }, readOnly: false, boxed: true, onToggle: () => {} })
  const r = await render(<Subtasks {...await props()} />)
  const handle = (id: string) => document.querySelector<HTMLElement>(`[data-subtask-row="${id}"] [data-move-handle]`)
  await waitFor(() => !!handle(one), 'the current step with its handle')
  handle(one)!.focus()
  await key(handle(one)!, 'ArrowDown', { altKey: true })
  await waitFor(async () => (await kids(parent))[0].id === two, 'moved')
  await r.rerender(<Subtasks {...await props()} />)
  // Step 1 now waits behind Show later: focus goes to Step 2's handle, the new current step.
  await waitFor(() => rows().join() === two, 'Step 2 alone')
  await waitFor(() => document.activeElement === handle(two), 'focus on the new current step')
  await r.unmount()
})
