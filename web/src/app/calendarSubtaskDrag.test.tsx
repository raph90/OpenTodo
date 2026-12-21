// @vitest-environment happy-dom
// A task open in the side panel beside the calendar: its subtasks drag onto a time as the
// planning list's tasks do (fork: subtask-drag-to-calendar).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { DEFAULT_SCALE } from '../lib/gridScale'
import { createTask, resetDeviceId } from '../lib/ops'
import { setCurrentUserId } from '../lib/sharing'
import { setTaskOpen } from '../lib/userPrefs'
import { setServerRowClick } from '../lib/rowClickPref'
import { flush, minWidthPx, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { CalendarView } from './CalendarView'
import { MonthView } from './MonthView'
import { PlanView } from './PlanView'
import { openTaskPanel, resetPanel } from './panel'
import { PanelHost } from './PanelHost'

const DAY = '2026-10-14'
const y = (minutes: number) => minutes * DEFAULT_SCALE
const original = window.matchMedia

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 8, 0))
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  mockFetch(noPublicLinks)
  await db.delete()
  await db.open()
  resetDeviceId()
  setCurrentUserId('me')
  resetPanel()
  localStorage.clear()
  window.matchMedia = ((q: string) => ({
    matches: /pointer:\s*fine/.test(q) ? true : /pointer:\s*coarse/.test(q) ? false : /min-height/.test(q) ? true : /max-width/.test(q) ? false : minWidthPx(q) <= 1280,
    media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
})
afterEach(() => {
  window.matchMedia = original
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  resetPanel()
})

describe('subtasks of a task beside the calendar', () => {
  it('drag onto a time: the subtask is due then', async () => {
    await setTaskOpen('panel')
    history.replaceState(null, '', `/day/${DAY}`)
    const parent = await createTask({ title: 'Move flat', due: { date: DAY, time: '09:00' }, estimate_minutes: 30 })
    const sub = await createTask({ title: 'Book the van', parent_id: parent, estimate_minutes: 15 })
    const r = await render(<><CalendarView mode="day" /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!r.container.querySelector(`[data-block="${parent}"]`), 'the grid')
    await act(async () => { openTaskPanel(parent) })
    const row = () => document.querySelector<HTMLElement>(`[data-subtask-row="${sub}"] [data-drag-id="subtask-to-calendar"]`)
    await waitFor(() => !!row(), 'the subtask in the panel')
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { top: 0, bottom: y(24 * 60), height: y(24 * 60), left: 0, right: 100, width: 100, x: 0, y: 0, toJSON() {} } as DOMRect
    })
    document.elementFromPoint = () => document.querySelector<HTMLElement>(`[data-drop-day="${DAY}"]`)!
    const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 50 }
    await act(async () => { row()!.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientY: y(60) })) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: y(60) + 6 })) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: y(14 * 60) })) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: y(14 * 60) })) })
    await waitFor(async () => (await db.tasks.get(sub))?.due?.time === '14:00', 'the subtask placed at 14:00')
    expect((await db.tasks.get(sub))?.due?.date).toBe(DAY)
    // The panel stays on the parent, so its next subtask drags at once.
    await flush()
    expect(document.querySelector('[data-detail-for]')?.getAttribute('data-detail-for')).toBe(parent)
    expect(row()).not.toBeNull()
    await r.unmount()
  })

  it('in the task dialog, which makes the calendar inert, subtasks do not drag', async () => {
    await setTaskOpen('dialog')
    history.replaceState(null, '', `/day/${DAY}`)
    const parent = await createTask({ title: 'Move flat', due: { date: DAY, time: '09:00' }, estimate_minutes: 30 })
    const sub = await createTask({ title: 'Book the van', parent_id: parent, estimate_minutes: 15 })
    const r = await render(<><CalendarView mode="day" /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!r.container.querySelector(`[data-block="${parent}"]`), 'the grid')
    await act(async () => { openTaskPanel(parent) })
    await waitFor(() => !!document.querySelector(`[data-detail-variant="dialog"] [data-subtask-row="${sub}"]`), 'the subtask in the dialog')
    expect(document.querySelector(`[data-subtask-row="${sub}"] [data-drag-id="subtask-to-calendar"]`)).toBeNull()
    await r.unmount()
  })

  it('narrowed below 48 rem, the panel is a sheet over an inert calendar: subtasks stop dragging', async () => {
    let width = 1280
    const changes = new Set<() => void>()
    window.matchMedia = ((q: string) => ({
      get matches() { return /pointer:\s*fine/.test(q) ? true : /pointer:\s*coarse/.test(q) ? false : /min-height/.test(q) ? true : /max-width/.test(q) ? false : minWidthPx(q) <= width },
      media: q, onchange: null, addEventListener(_: string, f: () => void) { changes.add(f) }, removeEventListener(_: string, f: () => void) { changes.delete(f) }, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia
    await setTaskOpen('panel')
    history.replaceState(null, '', `/day/${DAY}`)
    const parent = await createTask({ title: 'Move flat', due: { date: DAY, time: '09:00' }, estimate_minutes: 30 })
    const sub = await createTask({ title: 'Book the van', parent_id: parent, estimate_minutes: 15 })
    const r = await render(<><CalendarView mode="day" /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!r.container.querySelector(`[data-block="${parent}"]`), 'the grid')
    await act(async () => { openTaskPanel(parent) })
    const handle = () => document.querySelector(`[data-subtask-row="${sub}"] [data-drag-id="subtask-to-calendar"]`)
    await waitFor(() => !!handle(), 'the subtask drags beside the calendar')
    await act(async () => { width = 700; for (const f of [...changes]) f() })
    await waitFor(() => !!document.querySelector(`[data-detail-variant="panel"] [data-subtask-row="${sub}"]`) && !handle(), 'the sheet: no drag')
    await r.unmount()
  })

  for (const [name, View, cell] of [['Month', () => <MonthView date={DAY} />, 'data-month-day'], ['Plan', () => <PlanView date={DAY} />, 'data-plan-day']] as const) {
    it(`${name}: a subtask dropped on a day is due then, and the panel stays on the parent`, async () => {
      await setTaskOpen('panel')
      history.replaceState(null, '', `/${name.toLowerCase()}/${DAY}`)
      const parent = await createTask({ title: 'Move flat', due: { date: DAY, time: '09:00' }, estimate_minutes: 30 })
      const sub = await createTask({ title: 'Book the van', parent_id: parent, estimate_minutes: 15 })
      const r = await render(<><View /><PanelHost user={{ id: 'me' }} /></>)
      await waitFor(() => !!document.querySelector(`[${cell}="2026-10-16"]`), 'the grid')
      // Month opens the selected task beside it: select the parent as a click does.
      if (name === 'Month') {
        setServerRowClick('open')
        await waitFor(() => !!document.querySelector(`[data-month-task="${parent}"]`), 'the parent')
        await act(async () => { document.querySelector(`[data-month-task="${parent}"]`)!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })) })
      } else await act(async () => { openTaskPanel(parent) })
      const row = () => document.querySelector<HTMLElement>(`[data-subtask-row="${sub}"] [data-drag-id="subtask-to-calendar"]`)
      await waitFor(() => !!row(), 'the subtask in the panel')
      document.elementFromPoint = () => document.querySelector<HTMLElement>(`[${cell}="2026-10-16"]`)!
      const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 50 }
      await act(async () => { row()!.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientY: 10 })) })
      await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 40 })) })
      await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 80 })) })
      await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: 80 })) })
      await waitFor(async () => (await db.tasks.get(sub))?.due?.date === '2026-10-16', 'the subtask on the 16th')
      await flush()
      expect(document.querySelector('[data-detail-for]')?.getAttribute('data-detail-for')).toBe(parent)
      setServerRowClick('select')
      await r.unmount()
    })
  }

  it("a floating panel's scrim lets the drag through to the grid until the press ends", async () => {
    await setTaskOpen('panel')
    history.replaceState(null, '', `/day/${DAY}`)
    const parent = await createTask({ title: 'Move flat', due: { date: DAY, time: '09:00' }, estimate_minutes: 30 })
    const sub = await createTask({ title: 'Book the van', parent_id: parent, estimate_minutes: 15 })
    const r = await render(<><CalendarView mode="day" /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!r.container.querySelector(`[data-block="${parent}"]`), 'the grid')
    await act(async () => { openTaskPanel(parent) })
    const row = () => document.querySelector<HTMLElement>(`[data-subtask-row="${sub}"] [data-drag-id="subtask-to-calendar"]`)
    await waitFor(() => !!row(), 'the subtask in the panel')
    // The scrim a floating panel draws over the calendar (touch tablets).
    const scrim = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'fixed inset-0' }))
    scrim.setAttribute('data-panel-scrim', '')
    await act(async () => { row()!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1, pointerType: 'touch', clientX: 50, clientY: 50 })) })
    expect(scrim.style.pointerEvents).toBe('none')
    await act(async () => { window.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1 })) })
    expect(scrim.style.pointerEvents).toBe('')
    // On release, the drop's own pointerup handlers still hit-test through the scrim; it returns after them.
    await act(async () => { row()!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 2, pointerType: 'touch', clientX: 50, clientY: 50 })) })
    let atRelease = ''
    const seen = () => { atRelease = scrim.style.pointerEvents }
    window.addEventListener('pointerup', seen)
    await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 2 })) })
    window.removeEventListener('pointerup', seen)
    expect(atRelease).toBe('none')
    await waitFor(() => scrim.style.pointerEvents === '', 'the scrim back after the release')
    scrim.remove()
    await r.unmount()
  })
})
