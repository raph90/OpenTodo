// @vitest-environment happy-dom
// One sidebar on every screen (OpenSpec change steady-sidebar), Projects among the primary
// destinations, and the Habits and stats group (sidebar-habits-stats).
import 'fake-indexeddb/auto'
import { preferredGoalsTab, rememberGoalsTab } from '../lib/goalsTab'
import { beforeEach, describe, expect, it } from 'vitest'
import { todayISO } from '../lib/dates'
import { db } from '../lib/db'
import { setFavourite } from '../lib/favourites'
import { setGoalsOn } from '../lib/goalPrefs'
import { setHabitsOn } from '../lib/habitPrefs'
import { createNote } from '../lib/noteOps'
import { createProject, createTask, resetDeviceId, updateTask } from '../lib/ops'
import type { User } from '../lib/types'
import { click, key, render, waitFor } from '../ui/test-utils'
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

  it('keeps the same groups on Notes, Habits, Activities and Goals, with no habits of the day or active goals', async () => {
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
    for (const route of [{ view: 'notes' }, { view: 'habits' }, { view: 'habits', tab: 'activities' }, { view: 'goals', tab: 'goals' }, { view: 'goals', tab: 'stats' }] as const) {
      await r.rerender(<Sidebar route={route as never} user={user} onAddTask={() => {}} />)
      await waitFor(() => !!project(), `the Projects group on ${JSON.stringify(route)}`)
      expect(groups(r.container)).toEqual(onToday)
      // The Habits space's day and Active goals are gone; Add task stays.
      expect(r.container.textContent).not.toContain('Get fit')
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

describe('Habits, Activities and Stats as entries (sidebar-habits-stats)', () => {
  const entries = (el: Element | null) => [...(el?.querySelectorAll<HTMLElement>('[data-destination]') ?? [])].map((e) => e.textContent?.trim())

  it('the Tasks sidebar has a Habits and stats group; each is one click away, also from the Habits and Goals spaces', async () => {
    await setHabitsOn(true)
    await setGoalsOn(true)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    const group = () => r.container.querySelector('[data-testid="sidebar-habits-stats"]')
    await waitFor(() => entries(group()).length === 5, 'the group')
    const more = r.container.querySelector('[data-sidebar-more-menu], [data-testid="sidebar-more"]')!
    expect(group()!.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(entries(group())).toEqual(['Habits', 'Activities', 'Stats', 'Goals', 'Measures'])
    rememberGoalsTab('measures')
    await click([...group()!.querySelectorAll<HTMLElement>('[data-destination]')][2])
    expect(location.pathname).toBe('/goals/stats')
    expect(preferredGoalsTab()).toBe('stats')
    await r.rerender(<Sidebar route={{ view: 'notes' }} user={user} />)
    expect(entries(group())).toEqual(['Habits', 'Activities', 'Stats', 'Goals', 'Measures'])
    await click([...group()!.querySelectorAll<HTMLElement>('[data-destination]')][4])
    expect(location.pathname).toBe('/goals/measures')
    expect(preferredGoalsTab()).toBe('measures')
    await r.rerender(<Sidebar route={{ view: 'habits' }} user={user} />)
    expect(entries(group())).toEqual(['Habits', 'Activities', 'Stats', 'Goals', 'Measures'])
    await click([...group()!.querySelectorAll<HTMLElement>('[data-destination]')][3])
    expect(preferredGoalsTab()).toBe('goals')
    await r.rerender(<Sidebar route={{ view: 'goals', tab: 'stats' }} user={user} />)
    expect(entries(group())).toEqual(['Habits', 'Activities', 'Stats', 'Goals', 'Measures'])
    await r.unmount()
  })

  it('folds and remembers it on the device; with Habits and Goals off there is no group', async () => {
    await setHabitsOn(true)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    const group = () => r.container.querySelector('[data-testid="sidebar-habits-stats"]')
    await waitFor(() => entries(group()).join() === 'Habits,Activities', 'Habits only, without Goals')
    // Find open with no query yet: hidden for the whole find.
    await click(r.container.querySelector<HTMLButtonElement>('button[aria-label="Find in the sidebar"]')!)
    await waitFor(() => !group(), 'hidden while finding')
    await key(r.container.querySelector<HTMLInputElement>('input[aria-label="Find in the sidebar"]')!, 'Escape')
    await waitFor(() => !!group(), 'back after Find')
    await click(group()!.querySelector<HTMLElement>('button[aria-expanded]')!)
    expect(localStorage.getItem('ot.sidebar.group.habits')).toBe('0')
    await waitFor(() => entries(group()).length === 0, 'folded: no entries')
    await r.unmount()
    // A fresh sidebar (a reload) keeps it folded.
    const again = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    const group2 = () => again.container.querySelector('[data-testid="sidebar-habits-stats"]')
    await waitFor(() => group2()?.querySelector('button[aria-expanded]')?.getAttribute('aria-expanded') === 'false', 'still folded')
    expect(entries(group2())).toEqual([])
    await setHabitsOn(false)
    await waitFor(() => !group2(), 'no group with both off')
    await again.unmount()
  })
})
