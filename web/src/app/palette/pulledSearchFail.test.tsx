// @vitest-environment happy-dom
// pull-down-search: when the bar's code fails to load, the pulled Search lets go of its
// stand-in field and of the notice waiting for it (PR 195 review).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import type { User } from '../../lib/types'
import { render, waitFor } from '../../ui/test-utils'
import { afterSearch, holdKeyboard, pulledSearchOpened } from '../pullHold'
import { navigate } from '../router'
import { Shell } from '../Shell'
import { pullSearchRequest } from '../signals'

vi.mock('./CommandPalette', () => Promise.reject(new Error('Failed to fetch dynamically imported module')))

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User

beforeEach(async () => {
  await db.delete()
  await db.open()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('a pulled Search whose code fails to load releases its field and what waited for it', async () => {
  navigate({ view: 'today' })
  const r = await render(<Shell user={user} onLogout={() => {}} />)
  await waitFor(() => !!document.querySelector('main h1'), 'the page')
  const shown = vi.fn()
  holdKeyboard()
  pulledSearchOpened()
  pullSearchRequest.request('pull')
  afterSearch(shown)
  expect(document.querySelector('input[aria-hidden="true"]')).not.toBeNull()
  await waitFor(() => !!document.querySelector('[data-panel-error]'), 'the Reload fallback')
  await waitFor(() => shown.mock.calls.length === 1, 'the waiting notice')
  expect(document.querySelector('input[aria-hidden="true"]')).toBeNull()
  // A second pull while the fallback shows tries again and lets go again (PR 195 review).
  const again = vi.fn()
  holdKeyboard()
  pulledSearchOpened()
  pullSearchRequest.request('pull')
  afterSearch(again)
  await waitFor(() => again.mock.calls.length === 1, 'the second waiting notice')
  expect(document.querySelector('input[aria-hidden="true"]')).toBeNull()
  expect(document.querySelector('[data-panel-error]')).not.toBeNull()
  await r.unmount()
})
