// @vitest-environment happy-dom
// hold-to-select: on a phone, a hold on a row of the Filter results or of a saved view
// ticks it and opens no menu, as on every task list.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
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
  // Release opens the menu and starts a Dexie live query. Restoring timers after that
  // would discard the pending read along with the hold timer.
  vi.useRealTimers()
  await act(async () => {
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'touch', clientX: 30, clientY: 30 }))
    // The browser sends the hold's click before the next tap. The row swallows it.
    row.click()
  })
}

describe('a phone\'s hold on a view\'s row (hold-to-select)', () => {
  it('opens a draggable habit’s menu instead of selecting it in a saved list', async () => {
    const id = await createTask({ title: 'Stretch', priority: 1, due: { date: '2026-12-09' }, recurrence: 'every day' })
    await updateTask(id, { habit: true })
    const view = await createView({ name: 'Urgent', query: 'p1' })
    navigate({ view: 'view', id: view })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    const row = () => document.querySelector<HTMLElement>(`li[data-task-id="${id}"][data-day-entry="habit"]`)
    await waitFor(() => !!row())
    await holdStill(row()!)
    await waitFor(() => !!document.querySelector('[data-occurrence-action="note"]'))
    expect(document.querySelector('[data-selection-bar]')).toBeNull()
    await r.unmount()
  })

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

  it('on a narrow phone screen the hold ticks too, the boxes show, and a tap then ticks rather than opens', async () => {
    const coarse = window.matchMedia
    window.matchMedia = ((q: string) => {
      const r = coarse.call(window, q)
      return /min-width/.test(q) ? { ...r, matches: false } : r
    }) as typeof window.matchMedia
    const a = await createTask({ title: 'Renew passport', priority: 1 })
    const b = await createTask({ title: 'Book dentist', priority: 1 })
    const view = await createView({ name: 'Urgent', query: 'p1', pinned: true })
    const row = (id: string) => document.querySelector<HTMLElement>(`li[data-task-id="${id}"]`)!
    for (const route of [{ view: 'filter', q: 'p1' }, { view: 'view', id: view }] as const) {
      navigate(route)
      const r = await render(<Shell user={user} onLogout={() => {}} />)
      await waitFor(() => !!row(a) && !!row(b), `the rows of ${route.view}`)
      await holdStill(row(a))
      await waitFor(() => row(a).hasAttribute('data-ticked'), `the held row ticked in ${route.view}`)
      expect(document.querySelector('[role="menu"]')).toBeNull()
      await waitFor(() => !!row(b).querySelector('[data-phone-tick]'), `the boxes in ${route.view}`)
      // A tap on the row's body, not its box: in selection mode it ticks rather than opens.
      await act(async () => { row(b).querySelector<HTMLElement>('[data-phone-open]')!.click() })
      await waitFor(() => row(b).hasAttribute('data-ticked'), `a tap ticks in ${route.view}`)
      expect(location.pathname.startsWith('/task/')).toBe(false)
      await r.unmount()
    }
  })

  it('a viewer\'s task keeps its menu in the Filter results and in a saved view: the hold does not tick it', async () => {
    const { createProject } = await import('../../lib/ops')
    const project = await createProject({ name: 'Shared' })
    await db.memberships.put({ projectId: project, role: 'viewer', ownerId: 'someone', members: [] } as never)
    const id = await createTask({ title: 'Their task', project_id: project, priority: 1 })
    const view = await createView({ name: 'Urgent', query: 'p1', pinned: true })
    const row = () => document.querySelector<HTMLElement>(`li[data-task-id="${id}"]`)!
    for (const route of [{ view: 'filter', q: 'p1' }, { view: 'view', id: view }] as const) {
      navigate(route)
      const r = await render(<Shell user={user} onLogout={() => {}} />)
      await waitFor(() => !!row(), `the row in ${route.view}`)
      await holdStill(row())
      await waitFor(() => !!document.querySelector('[role="menu"], [role="dialog"]'), `the row menu in ${route.view}`)
      expect(row().hasAttribute('data-ticked')).toBe(false)
      await r.unmount()
    }
  })
})
