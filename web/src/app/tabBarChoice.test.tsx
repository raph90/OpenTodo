// @vitest-environment happy-dom
// Choosing the phone tab bar's destinations (fork: tab-bar-choice): Settings › Appearance › Layout › Tab bar,
// three tabs from Inbox, Today, Upcoming, Anytime, Calendar, Habits (while on), Views and Focus; per device.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { resetDeviceId } from '../lib/ops'
import { setTabChoice } from '../lib/tabBar'
import { click, render, waitFor } from '../ui/test-utils'
import type { User } from '../lib/types'
import { navigate, parseRoute } from './router'
import { Sidebar } from './Sidebar'
import { TabBar } from './TabBar'
import { TabBarSection } from './TabBarSection'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  navigate({ view: 'inbox' })
})
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

const tabs = () => [...document.querySelectorAll<HTMLElement>('[data-tab]')].map((el) => el.dataset.tab)

it('a saved choice is the bar; the Calendar tab opens the calendar', async () => {
  setTabChoice(['calendar', 'today', 'views'])
  const r = await render(<TabBar route={{ view: 'inbox' }} />)
  await waitFor(() => tabs().length === 3, 'the bar')
  expect(tabs()).toEqual(['calendar', 'today', 'views'])
  await click(document.querySelector<HTMLElement>('[data-tab="calendar"]')!)
  expect(['day', 'week', 'month', 'quarter', 'plan']).toContain(parseRoute(window.location.pathname).view)
  await r.unmount()
})

it('Habits while it is off: not offered, and a saved Habits tab gives its place to a default one', async () => {
  setTabChoice(['habits', 'today', 'calendar'])
  const r = await render(<><TabBar route={{ view: 'inbox' }} /><TabBarSection /></>)
  await waitFor(() => tabs().length === 3 && !!document.querySelector('[data-tab-choice="0"]'), 'the bar and the setting')
  expect(tabs()).toEqual(['inbox', 'today', 'calendar'])
  const options = [...document.querySelectorAll<HTMLOptionElement>('[data-tab-choice="0"] option')].map((o) => o.value)
  expect(options).not.toContain('habits')
  expect(options).toEqual(expect.arrayContaining(['inbox', 'today', 'upcoming', 'anytime', 'calendar', 'views', 'focus']))
  await r.unmount()
})

it('choosing a tab in Settings changes the bar at once, and a destination already on the bar swaps places', async () => {
  const r = await render(<><TabBar route={{ view: 'inbox' }} /><TabBarSection /></>)
  await waitFor(() => tabs().length === 3 && !!document.querySelector('[data-tab-choice="0"]'), 'the bar and the setting')
  const first = document.querySelector<HTMLSelectElement>('[data-tab-choice="0"]')!
  expect(first.value).toBe('inbox')
  await act(async () => {
    first.value = 'calendar'
    first.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await waitFor(() => tabs()[0] === 'calendar', 'the bar changed')
  expect(tabs()).toEqual(['calendar', 'today', 'upcoming'])
  // Today is already the second tab: choosing it first swaps the two.
  await act(async () => {
    first.value = 'today'
    first.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await waitFor(() => tabs()[0] === 'today', 'swapped')
  expect(tabs()).toEqual(['today', 'calendar', 'upcoming'])
  await r.unmount()
})

it('the phone drawer lists what the chosen tabs leave out, and Today, Calendar and Upcoming always: Views leaves', async () => {
  const original = window.matchMedia
  // A phone: below 768 px the sidebar is the drawer.
  window.matchMedia = ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
  setTabChoice(['calendar', 'today', 'views'])
  const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
  const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
  const primary = () => [...r.container.querySelectorAll('nav[data-sidebar-primary] [data-sidebar-item]')].map((b) => b.getAttribute('data-destination'))
  await waitFor(() => primary().length > 0, 'the drawer')
  expect(primary()).toEqual(['inbox', 'today', 'upcoming', 'anytime', 'projects', 'day', 'notes'])
  await r.unmount()
  window.matchMedia = original
})
