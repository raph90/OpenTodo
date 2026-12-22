// @vitest-environment happy-dom
// Plan from a list on Today (fork: today-plan-list): Today's menu opens the calendar's planning
// list beside the list, and s on a task of the list plans it for today.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { click, key, minWidthPx, render, waitFor } from '../ui/test-utils'
import { PLAN_OPEN_KEY } from './calendar/planOpen'
import { saveTray, ACTIVITIES_SOURCE } from './calendar/planSource'
import { PanelHost } from './PanelHost'
import { resetPanel } from './panel'
import { navigate } from './router'
import { TaskListView } from './TaskListView'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  navigate({ view: 'today' }, { replace: true })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
  navigate({ view: 'inbox' }, { replace: true })
})

const planList = () => document.querySelector('[data-panel-frame="calendar-plan"]')
async function openList() {
  await waitFor(() => !!document.querySelector('[data-page-header] button[aria-label="More actions"]'), 'the page header')
  await click(document.querySelector<HTMLElement>('[data-page-header] button[aria-label="More actions"]')!)
  await waitFor(() => !!document.querySelector('[data-today-plan]'), "Today's menu")
  await click(document.querySelector<HTMLElement>('[data-today-plan]')!)
  await waitFor(() => planList() !== null, 'the planning list')
}

describe('Plan from a list on Today', () => {
  it("opens from Today's menu and plans a task for today with s", async () => {
    const id = await createTask({ title: 'Renew passport' })
    const r = await render(<><TaskListView route={{ view: 'today' }} /><PanelHost /></>)
    await waitFor(() => !!document.querySelector('[data-page-header] button[aria-label="More actions"]'), 'the page header')
    await click(document.querySelector<HTMLElement>('[data-page-header] button[aria-label="More actions"]')!)
    await waitFor(() => !!document.querySelector('[data-today-plan]'), "Today's menu")
    await click(document.querySelector<HTMLElement>('[data-today-plan]')!)
    await waitFor(() => planList() !== null, 'the planning list')
    expect(planList()!.textContent).toContain('Drag a task onto Today')
    const row = () => planList()!.querySelector<HTMLElement>(`[data-tray-task="${id}"]`)
    await waitFor(() => row() !== null, 'the Inbox task')
    await key(row()!, 's')
    await waitFor(async () => (await db.tasks.get(id))?.due?.date === '2026-10-14', 'planned for today')
    await r.unmount()
  })

  it('beside Today the list offers no Activities source: one chosen in the calendar reads as the Inbox', async () => {
    saveTray(ACTIVITIES_SOURCE)
    const r = await render(<><TaskListView route={{ view: 'today' }} /><PanelHost /></>)
    await openList()
    expect(planList()!.querySelector('[data-plan-source]')!.getAttribute('data-plan-source')).toBe('inbox')
    await click(planList()!.querySelector<HTMLElement>('[data-plan-source]')!)
    await waitFor(() => document.body.textContent!.includes('No date'), 'the source picker')
    expect([...document.querySelectorAll('[role="option"]')].map((o) => o.textContent)).not.toContain('Activities')
    await r.unmount()
  })

  it('after s, focus moves to the next task of the list, ready for another s', async () => {
    const first = await createTask({ title: 'Renew passport' })
    const second = await createTask({ title: 'Call the plumber' })
    const r = await render(<><TaskListView route={{ view: 'today' }} /><PanelHost /></>)
    await openList()
    const row = (id: string) => planList()!.querySelector<HTMLElement>(`[data-tray-task="${id}"]`)
    await waitFor(() => !!row(first) && !!row(second), 'both tasks')
    row(first)!.focus()
    await key(row(first)!, 's')
    await waitFor(() => (document.activeElement as HTMLElement | null)?.dataset.trayTask === second, 'focus on the next task')
    await r.unmount()
  })
})

describe('the list left open on Today', () => {
  const original = window.matchMedia
  afterEach(() => { window.matchMedia = original })
  it('comes back on return from 1024 px, without opening it again', async () => {
    window.matchMedia = ((q: string) => ({
      matches: minWidthPx(q) <= 1280, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia
    localStorage.setItem(PLAN_OPEN_KEY, '1')
    const r = await render(<><TaskListView route={{ view: 'today' }} /><PanelHost /></>)
    await waitFor(() => planList() !== null, 'the planning list back')
    await r.unmount()
  })
})

describe('where a task from the list lands on Today', () => {
  it('a part heading, a group or a task target acts; any other target does nothing', async () => {
    const { dropOnToday } = await import('./task-list/TodayPlanHost')
    const id = await createTask({ title: 'Call Ana', due: { date: '2026-10-20' } })
    // A sidebar project row without a task drop (a viewer's project) gives only `project:<id>`: not Today.
    await dropOnToday(id, 'project:p-read-only')
    expect((await db.tasks.get(id))?.due).toEqual({ date: '2026-10-20' })
    // A row of Today's list counts as Today only while the release is inside the list.
    await dropOnToday(id, 'task:other')
    expect((await db.tasks.get(id))?.due).toEqual({ date: '2026-10-20' })
    await dropOnToday(id, 'task:other', true)
    expect((await db.tasks.get(id))?.due).toEqual({ date: '2026-10-14' })
    await dropOnToday(id, 'drop:part:evening')
    expect(await db.tasks.get(id)).toMatchObject({ due: { date: '2026-10-14' }, evening: true })
  })

  it("onto one of Today's slots the task joins it, only while the release is inside Today", async () => {
    const { dropOnToday } = await import('./task-list/TodayPlanHost')
    const { createSlot } = await import('../lib/slots')
    const id = await createTask({ title: 'File receipts', due: { date: '2026-10-20' }, estimate_minutes: 5 })
    const slot = await createSlot({ title: 'Admin', date: '2026-10-14', start: '16:00', minutes: 60 })
    await dropOnToday(id, `slot:${slot.id}`)
    expect((await db.slots.get(slot.id))?.task_ids).toEqual([])
    await dropOnToday(id, `slot:${slot.id}`, true)
    expect((await db.slots.get(slot.id))?.task_ids).toEqual([id])
    expect((await db.tasks.get(id))?.due?.date).toBe('2026-10-14')
  })

  it('dropped on Any time, a task due today at 09:00 leaves Morning: its time goes in the same batch', async () => {
    const { dropOnToday } = await import('./task-list/TodayPlanHost')
    const id = await createTask({ title: 'Call Ana', due: { date: '2026-10-14', time: '09:00' } })
    await dropOnToday(id, 'drop:part:none')
    expect(await db.tasks.get(id)).toMatchObject({ due: { date: '2026-10-14' }, day_part: null, evening: false })
    expect((await db.tasks.get(id))?.due?.time).toBeUndefined()
  })

  it('at 800 px, where the list covers Today, a tap plans the task', async () => {
    const original = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: minWidthPx(q) <= 800, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      const id = await createTask({ title: 'Renew passport' })
      const r = await render(<><TaskListView route={{ view: 'today' }} /><PanelHost /></>)
      await openList()
      const row = () => planList()!.querySelector<HTMLElement>(`[data-tray-task="${id}"]`)
      await waitFor(() => row() !== null, 'the Inbox task')
      await click(row()!)
      await waitFor(async () => (await db.tasks.get(id))?.due?.date === '2026-10-14', 'planned by a tap')
      await r.unmount()
    } finally {
      window.matchMedia = original
    }
  })

  it('a sidebar drop that writes nothing still says why', async () => {
    const { dropOnToday } = await import('./task-list/TodayPlanHost')
    const { bulkToast } = await import('./bulk/toastStore')
    // Already in the Inbox and repeating: the move keeps its schedule and explains it.
    const id = await createTask({ title: 'Water plants', due: { date: '2026-10-20' }, recurrence: 'every week' })
    await dropOnToday(id, 'drop:inbox')
    await waitFor(() => !!bulkToast()?.label, 'the explanation')
    expect(bulkToast()?.undoId ?? null).toBeNull()
  })
})
