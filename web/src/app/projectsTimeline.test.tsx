// @vitest-environment happy-dom
// The Projects page as a timeline, and a linked project's deadlines on a goal's plan
// (OpenSpec change projects-timeline).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { addDaysISO, logicalToday } from '../lib/dates'
import { db } from '../lib/db'
import { createGoal, setGoalLink } from '../lib/goalActions'
import { createProject, resetDeviceId, updateProject } from '../lib/ops'
import { click, render, waitFor } from '../ui/test-utils'
import { GoalPage } from './goals/GoalPage'
import { ProjectsView } from './ProjectsView'
import { navigate } from './router'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  navigate({ view: 'inbox' })
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

it('Show as timeline draws every project as a row, sub-projects indented, and remembers the choice', async () => {
  const today = logicalToday()
  const launch = await createProject({ name: 'Launch' })
  await updateProject(launch, { start_date: today, deadline: addDaysISO(today, 30) })
  const ads = await createProject({ name: 'Ads', parent_id: launch })
  await updateProject(ads, { start_date: addDaysISO(today, 2), deadline: addDaysISO(today, 40) })
  const r = await render(<ProjectsView />)
  await waitFor(() => !!r.container.querySelector('[data-projects-table]'), 'the table')
  await click(r.container.querySelector<HTMLElement>('[data-page-header] button[aria-label="More actions"]')!)
  await waitFor(() => !!document.querySelector('[data-menu-label="Show as timeline"]'))
  await click(document.querySelector<HTMLElement>('[data-menu-label="Show as timeline"]')!)
  await waitFor(() => !!r.container.querySelector(`[data-projects-timeline] [data-bar="${ads}"]`), 'the bars')
  expect(r.container.querySelector('[data-projects-table]')).toBeNull()
  expect(r.container.querySelector(`[data-bar="${launch}"]`)).not.toBeNull()
  // The timeline has no ticks, so the menu offers no selection (PR 166 review).
  await click(r.container.querySelector<HTMLElement>('[data-page-header] button[aria-label="More actions"]')!)
  await waitFor(() => !!document.querySelector('[data-menu-label="Show as table"]'))
  expect(document.querySelector('[data-menu-label="Select projects"]')).toBeNull()
  expect(document.querySelector('[data-menu-label="Select all"]')).toBeNull()
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  // Outside its parent's dates: flagged, in the row's name.
  expect(r.container.querySelector(`[data-timeline-row="${ads}"] [role="rowheader"] button`)!.getAttribute('aria-label')).toBe("Ads, Outside the parent project's dates")
  await r.unmount()
  const again = await render(<ProjectsView />)
  await waitFor(() => !!again.container.querySelector('[data-projects-timeline]'), 'the timeline again')
  await again.unmount()
})

it('an undated parent keeps its place above its dated sub-project, which keeps its indent; no Unscheduled group (PR 166 review)', async () => {
  const today = logicalToday()
  const home = await createProject({ name: 'Home' })
  const kitchen = await createProject({ name: 'Kitchen', parent_id: home })
  await updateProject(kitchen, { start_date: today, deadline: addDaysISO(today, 10) })
  const shed = await createProject({ name: 'Shed', parent_id: home })
  localStorage.setItem('opentodo:projects-view', JSON.stringify('timeline'))
  const r = await render(<ProjectsView />)
  if (!r.container.querySelector('[data-projects-timeline]')) {
    await waitFor(() => !!r.container.querySelector('[data-projects-table]'), 'the table')
    await click(r.container.querySelector<HTMLElement>('[data-page-header] button[aria-label="More actions"]')!)
    await waitFor(() => !!document.querySelector('[data-menu-label="Show as timeline"]'))
    await click(document.querySelector<HTMLElement>('[data-menu-label="Show as timeline"]')!)
  }
  await waitFor(() => !!r.container.querySelector(`[data-projects-timeline] [data-bar="${kitchen}"]`), 'the bars')
  const order = [...r.container.querySelectorAll('[data-timeline-row]')].map((e) => e.getAttribute('data-timeline-row'))
  expect(order.indexOf(home)).toBeLessThan(order.indexOf(kitchen))
  expect(order).toContain(shed)
  expect(r.container.querySelector('[data-timeline-group="unscheduled"]')).toBeNull()
  // The undated sub-project keeps its indent, as the dated one does.
  const pad = (id: string) => (r.container.querySelector<HTMLElement>(`[data-timeline-row="${id}"] [role="rowheader"]`)!.style.paddingLeft)
  expect(pad(shed)).toBe(pad(kitchen))
  expect(pad(shed)).not.toBe(pad(home))
  await r.unmount()
})

it("a goal's plan shows its linked project's deadlines, and its sub-projects', on their days", async () => {
  // A Tuesday, so today + 3 is in today's week (open) whatever day the locale starts weeks on.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 22, 10, 0))
  const today = logicalToday()
  const launch = await createProject({ name: 'Launch' })
  await updateProject(launch, { deadline: addDaysISO(today, 3) })
  const ads = await createProject({ name: 'Ads', parent_id: launch })
  await updateProject(ads, { deadline: addDaysISO(today, 1) })
  const other = await createProject({ name: 'Other' })
  await updateProject(other, { deadline: addDaysISO(today, 2) })
  const goal = await createGoal({ title: 'Ship it', start_date: today, target_date: addDaysISO(today, 20) })
  await setGoalLink(goal, 'project', launch)
  const page = await render(<GoalPage id={goal} />)
  await waitFor(() => !!document.querySelector(`[data-plan-deadline="${ads}"]`), 'the sub-project deadline')
  const dayOf = (id: string) => document.querySelector(`[data-plan-deadline="${id}"]`)!.closest('[data-plan-day]')!.getAttribute('data-plan-day')
  expect(dayOf(launch)).toBe(addDaysISO(today, 3))
  expect(dayOf(ads)).toBe(addDaysISO(today, 1))
  expect(document.querySelector(`[data-plan-deadline="${other}"]`)).toBeNull()
  await click(document.querySelector<HTMLElement>(`[data-plan-deadline="${launch}"] button`)!)
  await waitFor(() => location.pathname === `/project/${launch}`, 'the project opened')
  await page.unmount()
})

it("a goal's plan keeps a linked project's deadline while another workspace is open (PR 166 review)", async () => {
  // A Tuesday, so today + 3 is in today's week (open) whatever day the locale starts weeks on.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 22, 10, 0))
  const today = logicalToday()
  await db.workspaces.bulkPut([
    { id: 'home', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: 'u1' },
    { id: 'work', name: 'Work', icon: '', color: '', default: false, role: 'owner', ownerId: 'u1' },
  ])
  const launch = await createProject({ name: 'Launch' })
  await updateProject(launch, { deadline: addDaysISO(today, 3) })
  await db.projects.update(launch, { workspace_id: 'work' } as never)
  const goal = await createGoal({ title: 'Ship it', start_date: today, target_date: addDaysISO(today, 20) })
  await setGoalLink(goal, 'project', launch)
  const page = await render(<GoalPage id={goal} />)
  await waitFor(() => !!document.querySelector(`[data-plan-deadline="${launch}"]`), 'the deadline of a project in Work, seen from Personal')
  await page.unmount()
})
