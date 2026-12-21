// @vitest-environment happy-dom
// Plan from a list on Today (fork: today-plan-list): Today's menu opens the calendar's planning
// list beside the list, and s on a task of the list plans it for today.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { click, key, render, waitFor } from '../ui/test-utils'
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
})
