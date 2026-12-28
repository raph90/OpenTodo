// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setGoalsOn } from '../../lib/goalPrefs'
import type { User } from '../../lib/types'
import { click, minWidthPx, render, waitFor } from '../../ui/test-utils'
import { Sidebar } from '../Sidebar'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it.each([1280, 390])('offers Stats, Goals and Measures among the primary destinations, with no goal list, at %i px (sidebar-reorder)', async (width) => {
  await db.delete()
  await db.open()
  await setGoalsOn(true)
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('pointer: fine') ? width === 1280 : q.includes('pointer: coarse') ? width === 390 : minWidthPx(q) <= width,
    media: q, addEventListener() {}, removeEventListener() {},
  }))
  const r = await render(<Sidebar route={{ view: 'goals', tab: 'stats' }} user={{ id: 'u1', name: 'Ada' } as User} />)
  const links = () => [...r.container.querySelectorAll<HTMLButtonElement>('[data-sidebar-primary] [data-destination="goals"]')]
  await waitFor(() => links().length === 3, 'the links')
  expect(r.container.querySelector('[data-space-goal]')).toBeNull()
  expect(links().map((el) => el.textContent)).toEqual(['Stats', 'Goals', 'Measures'])
  expect(links()[0].getAttribute('aria-current')).toBe('page')
  await click(links()[2])
  expect(location.pathname).toBe('/goals/measures')
  await r.unmount()
})
