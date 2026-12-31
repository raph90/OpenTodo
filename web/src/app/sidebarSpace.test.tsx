// @vitest-environment happy-dom
// One sidebar on every screen (OpenSpec change steady-sidebar), Projects among the primary
// destinations, and Habits, Activities, Stats, Goals and Measures among them (sidebar-reorder).
import 'fake-indexeddb/auto'
import { preferredGoalsTab, rememberGoalsTab } from '../lib/goalsTab'
import { beforeEach, describe, expect, it } from 'vitest'
import { todayISO } from '../lib/dates'
import { db } from '../lib/db'
import { setFavourite } from '../lib/favourites'
import { setGoalsOn } from '../lib/goalPrefs'
import { setHabitsOn } from '../lib/habitPrefs'
import { setPeopleOn } from '../lib/peoplePrefs'
import { createNote } from '../lib/noteOps'
import { createProject, createTask, resetDeviceId, updateTask } from '../lib/ops'
import type { User } from '../lib/types'
import { click, render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { Sidebar } from './Sidebar'
import { resetSidebarLayout } from './sidebarLayout'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
  resetSidebarLayout()
  resetPanel()
  history.replaceState(null, '', '/')
})


describe('one sidebar on every screen (steady-sidebar)', () => {
  const groups = (c: HTMLElement) => [...c.querySelectorAll('[data-sidebar-scroll] h2, [data-sidebar-scroll] [data-sidebar-group-title]')].map((h) => h.textContent?.trim()).filter(Boolean)
  const primary = (c: HTMLElement) => [...c.querySelectorAll('[data-sidebar-primary] [data-destination]')].map((x) => x.getAttribute('data-destination'))

  it('Projects sits directly under Anytime and opens All projects', async () => {
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => primary(r.container).includes('projects'), 'Projects')
    const ids = primary(r.container)
    expect(ids.indexOf('projects')).toBe(ids.indexOf('anytime') + 1)
    await click(r.container.querySelector<HTMLButtonElement>('[data-sidebar-primary] [data-destination="projects"]')!)
    expect(location.pathname).toBe('/projects')
    await r.unmount()
  })

  it('shows People in the same sidebar only when enabled', async () => {
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => primary(r.container).includes('projects'), 'Projects')
    expect(primary(r.container)).not.toContain('people')
    await setPeopleOn(true)
    await waitFor(() => primary(r.container).includes('people'), 'People')
    await click(r.container.querySelector<HTMLButtonElement>('[data-destination="people"]')!)
    expect(location.pathname).toBe('/people')
    await r.unmount()
  })

  it('keeps the same groups and shows open goals only on the Goals tab', async () => {
    await setHabitsOn(true)
    await setGoalsOn(true)
    const home = await createProject({ name: 'Home' })
    const read = await createTask({ title: 'Read', due: { date: todayISO() }, recurrence: 'every day' })
    await updateTask(read, { habit: true })
    await db.goals.put({ id: 'g1', title: 'Get fit', created_at: 1, updated_at: 1 } as never)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} onAddTask={() => {}} />)
    const project = () => r.container.querySelector(`[data-project-id="${home}"]`)
    await waitFor(() => !!project(), 'the Projects group on Today')
    const onToday = groups(r.container)
    for (const route of [{ view: 'notes' }, { view: 'habits' }, { view: 'habits', tab: 'activities' }, { view: 'goals', entryTab: 'goals' }, { view: 'goals', tab: 'stats' }] as const) {
      await r.rerender(<Sidebar route={route as never} user={user} onAddTask={() => {}} />)
      await waitFor(() => !!project(), `the Projects group on ${JSON.stringify(route)}`)
      expect(groups(r.container)).toEqual(onToday)
      if (route.view === 'goals' && 'entryTab' in route) {
        await waitFor(() => !!r.container.textContent?.includes('Get fit'), 'open goal on Goals')
      } else expect(r.container.textContent).not.toContain('Get fit')
      expect(r.container.querySelector(`[data-space-habit="${read}"]`)).toBeNull()
      expect(r.container.querySelector('button[aria-label="Add task"]')).not.toBeNull()
    }
    await r.unmount()
  })

  it('a pinned note sits in Favourites, on any screen', async () => {
    const note = await createNote({ title: 'Recipes' } as never)
    await setFavourite('note', typeof note === 'string' ? note : (note as { id: string }).id, true)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => !!r.container.textContent?.includes('Recipes'), 'the pinned note in Favourites')
    await r.unmount()
  })
})

describe('Habits, Activities, Stats, Goals and Measures as primary destinations (sidebar-reorder)', () => {
  const primary = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('[data-sidebar-primary] [data-destination]')]
  const names = (c: HTMLElement) => primary(c).map((e) => e.textContent?.trim())
  const entry = (c: HTMLElement, name: string) => primary(c).find((e) => e.textContent?.trim() === name)!

  it('follow Projects in Primary, with no Habits and stats group; each is one click away from any screen', async () => {
    await setHabitsOn(true)
    await setGoalsOn(true)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => names(r.container).includes('Measures'), 'the destinations')
    const at = names(r.container).indexOf('Projects')
    expect(names(r.container).slice(at, at + 6)).toEqual(['Projects', 'Habits', 'Activities', 'Stats', 'Goals', 'Measures'])
    expect(r.container.querySelector('[data-testid="sidebar-habits-stats"]')).toBeNull()
    rememberGoalsTab('measures')
    await click(entry(r.container, 'Stats'))
    expect(location.pathname).toBe('/goals/stats')
    expect(preferredGoalsTab()).toBe('stats')
    await r.rerender(<Sidebar route={{ view: 'notes' }} user={user} />)
    await click(entry(r.container, 'Measures'))
    expect(location.pathname).toBe('/goals/measures')
    expect(preferredGoalsTab()).toBe('measures')
    await r.rerender(<Sidebar route={{ view: 'habits' }} user={user} />)
    await click(entry(r.container, 'Goals'))
    expect(preferredGoalsTab()).toBe('goals')
    await r.unmount()
  })

  it('marks the open tab current, and not on a stat or measure of its own', async () => {
    await setGoalsOn(true)
    const r = await render(<Sidebar route={{ view: 'goals', tab: 'measures' }} user={user} />)
    await waitFor(() => names(r.container).includes('Measures'), 'the destinations')
    const current = () => primary(r.container).filter((e) => e.getAttribute('aria-current') === 'page').map((e) => e.textContent?.trim())
    expect(current()).toEqual(['Measures'])
    await r.rerender(<Sidebar route={{ view: 'goals', tab: 'measures', measure: 'weight' }} user={user} />)
    expect(current()).toEqual([])
    await r.unmount()
  })

  it('show only while their space is on', async () => {
    await setHabitsOn(true)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => names(r.container).includes('Activities'), 'Habits only, without Goals')
    expect(names(r.container)).not.toContain('Stats')
    await setHabitsOn(false)
    await waitFor(() => !names(r.container).includes('Habits'), 'gone with Habits off')
    await r.unmount()
  })
})
