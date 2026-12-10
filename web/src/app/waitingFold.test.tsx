// @vitest-environment happy-dom
// Collapse waiting steps (fork: hide-dependents): per device and per page, a project shows its
// available steps; the waiting ones fold under "+N more steps", the blocked ones under a lock.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useDatabase } from '../lib/db'
import { setDateTime } from '../lib/dates'
import { setBlockedBy } from '../lib/dependencies'
import { createProject, createTask, resetDeviceId, updateProject } from '../lib/ops'
import { click, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { resetCollapsedGroups } from './collapsedGroups'
import { resetPanel } from './panel'
import { TaskListView } from './TaskListView'
import { setFoldWaiting } from './task-list/waitingFoldStore'

let n = 0
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 30, 12, 0))
  useDatabase(`waiting-fold-${Date.now()}-${n++}`)
  resetDeviceId()
  resetCollapsedGroups()
  mockFetch(noPublicLinks)
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
})
const mounted: { unmount: () => Promise<void> }[] = []
afterEach(async () => {
  for (const r of mounted.splice(0)) await r.unmount()
  vi.useRealTimers()
  resetPanel()
})

const titles = () => [...document.querySelectorAll<HTMLElement>('[data-task-id]')].map((r) => r.querySelector('[data-row-title], [data-title]')?.textContent ?? r.textContent ?? '')
const has = (title: string) => titles().some((x) => x.includes(title))
const fold = () => document.querySelector<HTMLElement>('[data-waiting-fold]')

async function moveHouse() {
  const project = await createProject({ name: 'Move house' })
  await createTask({ title: 'Book van', project_id: project })
  await createTask({ title: 'Pack kitchen', project_id: project })
  await createTask({ title: 'Hand over keys', project_id: project })
  await updateProject(project, { flow_mode: 'sequential' })
  return project
}

it('off by default: every step is listed', async () => {
  const project = await moveHouse()
  const r = await render(<TaskListView route={{ view: 'project', id: project }} />)
  mounted.push(r)
  await waitFor(() => has('Hand over keys'), 'all steps')
  expect(fold()).toBeNull()
})

it('on: the first step shows, "+2 more steps" opens the rest in place and "Show less" folds them again', async () => {
  const project = await moveHouse()
  setFoldWaiting({ kind: 'project', id: project }, true)
  const r = await render(<TaskListView route={{ view: 'project', id: project }} />)
  mounted.push(r)
  await waitFor(() => !!fold(), 'the fold row')
  expect(has('Book van')).toBe(true)
  expect(has('Pack kitchen')).toBe(false)
  expect(fold()!.textContent).toContain('+2 more steps')
  await click(fold()!.querySelector<HTMLElement>('[data-waiting-toggle]')!)
  await waitFor(() => has('Hand over keys'), 'opened')
  expect(fold()!.textContent).toContain('Show less')
  await click(fold()!.querySelector<HTMLElement>('[data-waiting-toggle]')!)
  await waitFor(() => !has('Pack kitchen'), 'folded again')
})

it('a task blocked by an open task folds under its own lock row, even when its blocker is in another list', async () => {
  const project = await createProject({ name: 'Garden' })
  await createTask({ title: 'Buy seeds', project_id: project })
  const plant = await createTask({ title: 'Plant beans', project_id: project })
  const elsewhere = await createTask({ title: 'Fix the fence', project_id: null })
  await setBlockedBy(plant, [elsewhere])
  setFoldWaiting({ kind: 'project', id: project }, true)
  const r = await render(<TaskListView route={{ view: 'project', id: project }} />)
  mounted.push(r)
  await waitFor(() => !!fold(), 'the fold row')
  expect(has('Plant beans')).toBe(false)
  const blocked = fold()!.querySelector<HTMLElement>('[data-waiting-blocked]')!
  expect(blocked.textContent).toContain('+1 blocked')
  expect(blocked.querySelector('[data-icon="lock"]')).not.toBeNull()
  expect(fold()!.querySelector('[data-waiting-steps]')).toBeNull()
})

it('the Display panel offers the switch on a project page, and it applies at once', async () => {
  const project = await moveHouse()
  const r = await render(<TaskListView route={{ view: 'project', id: project }} />)
  mounted.push(r)
  await waitFor(() => has('Hand over keys'), 'all steps')
  await click(document.querySelector('[data-display-trigger]')!)
  const sw = () => document.querySelector<HTMLElement>('[data-display-panel] [data-display-fold-waiting] [role="switch"], [data-display-panel] [data-display-fold-waiting] input')
  await waitFor(() => !!sw(), 'the switch')
  await click(sw()!)
  await waitFor(() => !!fold() && !has('Pack kitchen'), 'folded')
})
