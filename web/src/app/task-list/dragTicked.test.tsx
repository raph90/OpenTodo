// @vitest-environment happy-dom
// OpenSpec change drag-ticked-together (GitHub issue 1498): a ticked row dragged
// among the rows of the Inbox takes the other ticked rows along, as one batch
// with one Undo; an unticked row still moves alone.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { compareByPosition } from '../../lib/ordering'
import { createTask, resetDeviceId } from '../../lib/ops'
import { click, render, waitFor } from '../../ui/test-utils'
import { PanelHost } from '../PanelHost'
import { resetPanel } from '../panel'
import { TaskListView } from '../TaskListView'
import { hideBulkToast } from '../bulk/toastStore'
import { UndoToast } from '../bulk/UndoToast'

let n = 0
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  useDatabase(`drag-ticked-${Date.now()}-${n++}`)
  resetDeviceId()
})
const mounted: { unmount: () => Promise<void> }[] = []
afterEach(async () => {
  for (const r of mounted.splice(0)) await r.unmount()
  vi.useRealTimers()
  hideBulkToast()
  resetPanel()
  history.replaceState(null, '', '/')
})

const row = (id: string) => document.querySelector<HTMLElement>(`[data-task-id="${id}"]`)!
const tick = (title: string) => document.querySelector<HTMLElement>(`[data-tick][aria-label="Select ${title}"]`)!
const toast = () => document.querySelector('[data-bulk-toast]')?.textContent ?? ''
const order = async () => (await db.tasks.toArray()).filter((t) => !t.parent_id && !t.deleted_at).sort(compareByPosition).map((t) => t.title)

async function inbox(...titles: string[]) {
  const ids: Record<string, string> = {}
  for (const t of titles) ids[t] = await createTask({ title: t })
  const r = await render(<><TaskListView route={{ view: 'inbox' }} /><PanelHost /><UndoToast /></>)
  mounted.push(r)
  await waitFor(() => document.body.textContent!.includes(titles[titles.length - 1]))
  return ids
}

/** Press on `el`, move over `over` (its top quarter: without layout rows are zero high), release. */
async function drag(el: Element, over: Element) {
  document.elementFromPoint = () => over
  await act(async () => {
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 }))
    window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 60 }))
  })
  const ghost = document.querySelector('[data-drag-ghost]')?.textContent ?? document.body.lastElementChild?.textContent ?? ''
  await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 60 })) })
  return { ghost }
}

describe('dragging ticked rows within a list', () => {
  it('Reorder three at once: the ticked rows land together above the row, the toast offers Undo', async () => {
    const ids = await inbox('A', 'B', 'C', 'D', 'E')
    await click(tick('B'))
    await click(tick('D'))
    const { ghost } = await drag(row(ids.D), row(ids.A))
    expect(ghost).toContain('2 tasks')
    await waitFor(async () => (await order()).join() === 'B,D,A,C,E', 'B and D above A')
    await waitFor(() => toast().includes('2 tasks moved'))
    expect(toast()).toContain('Undo')
  })

  it('an unticked row still moves alone', async () => {
    const ids = await inbox('A', 'B', 'C', 'D', 'E')
    await click(tick('B'))
    await click(tick('D'))
    await drag(row(ids.E), row(ids.A))
    await waitFor(async () => (await order()).join() === 'E,A,B,C,D', 'E alone above A')
  })
})

describe('a phone\'s hold, then a drag (hold-to-select)', () => {
  it('holding an unticked row ticks it, and the same press then drags the whole selection', async () => {
    const real = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: /pointer:\s*coarse/.test(q) ? true : /pointer:\s*fine/.test(q) ? false : real.call(window, q).matches, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      const ids = await inbox('A', 'B', 'C', 'D', 'E')
      await click(tick('B'))
      await click(tick('D'))
      document.elementFromPoint = () => row(ids.A)
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
      await act(async () => { row(ids.E).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 4, pointerType: 'touch', clientX: 10, clientY: 10 })) })
      await act(async () => { vi.advanceTimersByTime(400) })
      expect(row(ids.E).hasAttribute('data-ticked')).toBe(true)
      await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 4, pointerType: 'touch', clientX: 10, clientY: 60 })) })
      const ghost = document.querySelector('[data-drag-ghost]')?.textContent ?? document.body.lastElementChild?.textContent ?? ''
      await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 4, pointerType: 'touch', clientX: 10, clientY: 60 })) })
      vi.useRealTimers()
      vi.useFakeTimers({ toFake: ['Date'] })
      expect(ghost).toContain('3 tasks')
      await waitFor(async () => (await order()).join() === 'B,D,E,A,C', 'B, D and E above A')
    } finally { window.matchMedia = real }
  })
})

describe('a phone\'s hold on a row that cannot be ticked (hold-to-select)', () => {
  it('a read-only task on Today keeps its menu: the hold neither ticks nor swallows it', async () => {
    const real = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: /pointer:\s*coarse/.test(q) ? true : /pointer:\s*fine/.test(q) ? false : real.call(window, q).matches, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      const { createProject } = await import('../../lib/ops')
      const project = await createProject({ name: 'Shared' })
      await db.memberships.put({ projectId: project, role: 'viewer', ownerId: 'someone', members: [] } as never)
      const mine = await createTask({ title: 'Mine', due: { date: '2026-10-14' } })
      const theirs = await createTask({ title: 'Theirs', project_id: project, due: { date: '2026-10-14' } })
      const r = await render(<><TaskListView route={{ view: 'today' }} /><PanelHost /><UndoToast /></>)
      mounted.push(r)
      await waitFor(() => !!document.querySelector(`[data-task-id="${theirs}"]`) && !!document.querySelector(`[data-task-id="${mine}"]`), 'both rows')
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
      await act(async () => { row(theirs).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 6, pointerType: 'touch', clientX: 10, clientY: 10 })) })
      await act(async () => { vi.advanceTimersByTime(400) })
      await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 6, pointerType: 'touch', clientX: 10, clientY: 10 })) })
      await act(async () => { vi.advanceTimersByTime(10) })
      vi.useRealTimers()
      vi.useFakeTimers({ toFake: ['Date'] })
      await waitFor(() => !!document.querySelector('[role="menu"]'), 'the row menu')
      expect(row(theirs).hasAttribute('data-ticked')).toBe(false)
      expect(document.querySelector('[data-selection-bar]')).toBeNull()
    } finally { window.matchMedia = real }
  })
})
