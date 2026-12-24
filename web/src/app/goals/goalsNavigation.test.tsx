// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setGoalsOn } from '../../lib/goalPrefs'
import type { User } from '../../lib/types'
import { click, minWidthPx, render, waitFor } from '../../ui/test-utils'
import { Sidebar } from '../Sidebar'
import { useGoalsModel } from './useGoalsModel'

vi.mock('./useGoalsModel', () => {
  const pending = new Promise(() => {})
  return { useGoalsModel: vi.fn(() => { throw pending }) }
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it.each([1280, 390])('offers tab links while Active goals is pending at %i px', async (width) => {
  await db.delete()
  await db.open()
  await setGoalsOn(true)
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('pointer: fine') ? width === 1280 : q.includes('pointer: coarse') ? width === 390 : minWidthPx(q) <= width,
    media: q, addEventListener() {}, removeEventListener() {},
  }))
  const close = vi.fn()
  const r = await render(<Sidebar route={{ view: 'goals', tab: 'stats' }} user={{ id: 'u1', name: 'Ada' } as User} onCloseDrawer={close} />)
  await waitFor(() => vi.mocked(useGoalsModel).mock.calls.length > 0, 'pending goal tree')
  const links = [...r.container.querySelectorAll<HTMLButtonElement>('[data-testid="sidebar-habits-stats"] [data-goals-links] [data-sidebar-item]')]
  expect(links.map((el) => el.textContent)).toEqual(['Stats', 'Goals', 'Measures'])
  expect(links[0].getAttribute('aria-current')).toBe('page')
  await click(links[2])
  expect(location.pathname).toBe('/goals/measures')
  expect(close).toHaveBeenCalledOnce()
  await r.unmount()
})
