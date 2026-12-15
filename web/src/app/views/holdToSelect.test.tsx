// @vitest-environment happy-dom
// hold-to-select: on a phone, a hold on a row of the Filter results or of a saved view
// ticks it and opens no menu, as on every task list.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { createTask, resetDeviceId } from '../../lib/ops'
import type { User } from '../../lib/types'
import { createView } from '../../lib/views'
import { render, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { navigate } from '../router'
import { Shell } from '../Shell'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const real = window.matchMedia

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  history.replaceState(null, '', '/')
  // A phone: a finger is the primary pointer, the window is wide enough for the desktop shell's lists.
  window.matchMedia = ((q: string) => ({ matches: /pointer:\s*coarse/.test(q) ? true : /pointer:\s*fine/.test(q) ? false : real.call(window, q).matches, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
})
afterEach(() => {
  window.matchMedia = real
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

async function holdStill(row: HTMLElement) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  await act(async () => { row.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: 30, clientY: 30, isPrimary: true })) })
  await act(async () => { vi.advanceTimersByTime(400) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'touch', clientX: 30, clientY: 30 })) })
  await act(async () => { vi.advanceTimersByTime(10) })
  vi.useRealTimers()
}

describe('a phone\'s hold on a view\'s row (hold-to-select)', () => {
  it('ticks the row in the Filter results and in a saved view, and opens no menu', async () => {
    const id = await createTask({ title: 'Renew passport', priority: 1 })
    const view = await createView({ name: 'Urgent', query: 'p1', pinned: true })
    const row = () => document.querySelector<HTMLElement>(`li[data-task-id="${id}"]`)!
    navigate({ view: 'filter', q: 'p1' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!row(), 'the Filter results row')
    await holdStill(row())
    await waitFor(() => row().hasAttribute('data-ticked'), 'the Filter row ticked')
    expect(document.querySelector('[role="menu"]')).toBeNull()

    navigate({ view: 'view', id: view })
    await waitFor(() => !!document.querySelector(`[data-drop-target^="vrow:"][data-task-id="${id}"]`), 'the saved view row')
    await waitFor(() => !row().hasAttribute('data-ticked'), 'a fresh selection')
    await holdStill(row())
    await waitFor(() => row().hasAttribute('data-ticked'), 'the saved view row ticked')
    expect(document.querySelector('[role="menu"]')).toBeNull()
    await r.unmount()
  })
})
