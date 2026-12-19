// @vitest-environment happy-dom
// The calendar and "Open tasks: In a side panel" (OpenSpec change calendar-side-panel,
// GitHub issue #3161): from the side panel's width a task opened in Day, Week, Month or
// Plan, and in a project's Calendar layout, shows in the shell's panel slot in place of
// the planning list; closing it brings the planning list back if it was open. Narrower
// screens keep opening the page unless they use the touch tablet layout.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setMeta } from '../lib/db'
import { placeHabit } from '../lib/habitInstanceActions'
import { createProject, createTask, resetDeviceId, updateTask } from '../lib/ops'
import { createSlot } from '../lib/slots'
import { saveViewMode } from '../lib/sections'
import { setServerRowClick } from '../lib/rowClickPref'
import { setCurrentUserId } from '../lib/sharing'
import { setTaskOpen } from '../lib/userPrefs'
import { click, key, minWidthPx, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { CalendarView } from './CalendarView'
import { MonthView } from './MonthView'
import { PlanView } from './PlanView'
import { PLAN_OPEN_KEY } from './calendar/PlanPanel'
import { panelOccupant, panelTaskId, resetPanel } from './panel'
import { PanelHost } from './PanelHost'
import { TaskListView } from './TaskListView'

const original = window.matchMedia
const maxWidthPx = (q: string) => { const m = /max-width:\s*([\d.]+)(px|rem)/.exec(q)!; return Number(m[1]) * (m[2] === 'rem' ? 16 : 1) }
function viewport(px: number, touch = false) {
  window.matchMedia = ((q: string) => ({
    matches: /pointer:\s*fine/.test(q) ? !touch : /pointer:\s*coarse/.test(q) ? touch : /min-height/.test(q) ? true
      : /max-width/.test(q) ? px <= maxWidthPx(q) : minWidthPx(q) <= px,
    media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  // Calendar events answer 404 (no subscriptions); the header's public links, none.
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  mockFetch(noPublicLinks)
  await db.delete()
  await db.open()
  resetDeviceId()
  setCurrentUserId('me')
  resetPanel()
  localStorage.clear()
  viewport(1280)
  setServerRowClick('open')
})
afterEach(() => {
  window.matchMedia = original
  setServerRowClick('select')
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

const mouseClick = (el: Element) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })) })
const docked = () => document.querySelector<HTMLElement>('[data-detail-variant="panel"]')?.getAttribute('data-detail-for') ?? null
const planShown = () => { const o = panelOccupant(); return o?.kind === 'custom' && o.key === 'calendar-plan' }

describe('the calendar with the side panel (calendar-side-panel)', () => {
  it.each(['day', 'week'] as const)('keeps the task open on a slot and an event in %s', async (mode) => {
    await setTaskOpen('panel')
    const date = '2026-10-14'
    history.replaceState(null, '', `/${mode}/${date}`)
    const id = await createTask({ title: 'Call', due: { date, time: '09:00' }, estimate_minutes: 30 })
    const slot = await createSlot({ date, start: '11:00', minutes: 60, title: 'Admin' })
    await db.calendarSubscriptions.put({ id: 's', name: 'Work', color: '#2563eb', enabled: true, lastSuccessAt: Date.now() })
    await db.calendarEvents.put({
      id: 'meeting', uid: 'meeting', subscriptionId: 's', summary: 'Meeting', location: '', allDay: false, free: false,
      start: { date, time: '13:00' }, end: { date, time: '14:00' }, access: { update: true, delete: true },
    })
    await setMeta('calendar.events.window', { from: '2026-01-01', to: '2026-12-31', fetchedAt: Date.now() })
    const r = await render(<><CalendarView mode={mode} /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!r.container.querySelector('[data-event="meeting"]') && !!r.container.querySelector(`[data-slot="${slot.id}"]`))
    await mouseClick(r.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => docked() === id)
    await key(document.body, 'j')
    expect(r.container.querySelector('[data-event="meeting"]')?.classList.contains('ring-accent')).toBe(true)
    expect(panelTaskId()).toBe(id)
    await click(r.container.querySelector(`[data-slot="${slot.id}"]`)!)
    expect(r.container.querySelector(`[data-slot="${slot.id}"]`)?.classList.contains('ring-accent')).toBe(true)
    expect(panelTaskId()).toBe(id)
    await r.unmount()
  })

  it('follows a habit placement to its series', async () => {
    await setTaskOpen('panel')
    const date = '2026-10-14'
    history.replaceState(null, '', `/day/${date}`)
    const id = await createTask({ title: 'Call', due: { date, time: '09:00' }, estimate_minutes: 30 })
    const habit = await createTask({ title: 'Journal', due: { date: '2026-10-13' }, recurrence: 'every day' })
    await updateTask(habit, { habit: true })
    await placeHabit(habit, '10:00', { today: date })
    const r = await render(<><CalendarView mode="day" /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!r.container.querySelector(`[data-block="${habit}"]`))
    await mouseClick(r.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => docked() === id)
    await key(document.body, 'j')
    await waitFor(() => location.pathname === `/habits/${habit}`, 'the habit series')
    await r.unmount()
  })

  it('a task opened in Day replaces the planning list, and closing it brings the list back', async () => {
    await setTaskOpen('panel')
    localStorage.setItem(PLAN_OPEN_KEY, '1')
    history.replaceState(null, '', '/day/2026-10-14')
    const id = await createTask({ title: 'Call the bank', due: { date: '2026-10-14', time: '15:00' }, estimate_minutes: 30 })
    const r = await render(<><CalendarView mode="day" /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(planShown, 'the planning list')
    await waitFor(() => !!r.container.querySelector(`[data-block="${id}"]`), 'the block')
    await mouseClick(r.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => docked() === id, 'the task in the side panel')
    expect(location.pathname).toBe('/day/2026-10-14')
    expect(document.querySelector('[data-panel-frame="calendar-plan"]')).toBeNull()

    await click(document.querySelector('[data-detail-variant="panel"] [data-panel-header] [data-overlay-close]')!)
    await waitFor(planShown, 'the planning list back')
    expect(docked()).toBeNull()
    await r.unmount()
  })

  it('without the planning list, closing the task leaves the slot empty', async () => {
    await setTaskOpen('panel')
    history.replaceState(null, '', '/month/2026-10-14')
    const id = await createTask({ title: 'Pay rent', due: { date: '2026-10-16' } })
    const r = await render(<><MonthView /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!r.container.querySelector(`[data-month-task="${id}"]`), 'the row')
    await mouseClick(r.container.querySelector(`[data-month-task="${id}"]`)!)
    await waitFor(() => docked() === id, 'the task in the side panel')
    expect(location.pathname).toBe('/month/2026-10-14')
    await click(document.querySelector('[data-detail-variant="panel"] [data-panel-header] [data-overlay-close]')!)
    await waitFor(() => panelOccupant() === null, 'the slot empty')
    expect(document.querySelector('[data-split-empty]')).toBeNull()
    await r.unmount()
  })

  it('in a project\'s Calendar layout too', async () => {
    await setTaskOpen('panel')
    localStorage.setItem('ot.calendar.mode', 'day')
    const home = await createProject({ name: 'Home' })
    await saveViewMode(home, 'calendar')
    history.replaceState(null, '', `/project/${home}`)
    const id = await createTask({ title: 'Fix the door', project_id: home, due: { date: '2026-10-14', time: '10:00' } })
    const r = await render(<><TaskListView route={{ view: 'project', id: home }} /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!r.container.querySelector(`[data-block="${id}"]`), 'the block')
    // The calendar keeps the slot for the planning list: no "No task selected" beside it.
    expect(document.querySelector('[data-split-empty]')).toBeNull()
    await mouseClick(r.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => docked() === id, 'the task in the side panel')
    expect(location.pathname).toBe(`/project/${home}`)
    await r.unmount()
  })

  describe.each(['day', 'week', 'month', 'plan'] as const)('%s on a touch tablet', (mode) => {
    it.each([[800, 'default'], [800, 'page'], [1180, 'default'], [1180, 'page']] as const)('at %i px respects the %s opening choice', async (width, choice) => {
      viewport(width, true)
      if (choice === 'page') await setTaskOpen('page')
      const date = '2026-10-14'
      history.replaceState(null, '', `/${mode}/${date}`)
      const id = await createTask({ title: 'Call', due: { date, time: '11:00' }, estimate_minutes: 30 })
      const view = mode === 'plan' ? <PlanView /> : mode === 'month' ? <MonthView /> : <CalendarView mode={mode} />
      const r = await render(<>{view}<PanelHost user={{ id: 'me' }} /></>)
      const attr = mode === 'plan' || mode === 'month' ? `${mode}-task` : 'block'
      const task = () => r.container.querySelector(`[data-${attr}="${id}"]`)
      await waitFor(() => !!task(), 'calendar task')
      await mouseClick(task()!)
      await waitFor(() => panelTaskId() === id || location.pathname === `/task/${id}`, 'open task')
      if (choice === 'page') expect(location.pathname).toBe(`/task/${id}`)
      else {
        expect(panelTaskId()).toBe(id)
        await waitFor(() => !!document.querySelector(`[data-detail-for="${id}"][data-floating]`), 'floating panel')
      }
      await r.unmount()
    })
  })

  it('a phone still opens the task page', async () => {
    await setTaskOpen('panel')
    viewport(390)
    history.replaceState(null, '', '/day/2026-10-14')
    const id = await createTask({ title: 'Call the bank', due: { date: '2026-10-14', time: '15:00' }, estimate_minutes: 30 })
    const r = await render(<><CalendarView mode="day" /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!r.container.querySelector(`[data-block="${id}"]`), 'the block')
    await mouseClick(r.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => location.pathname === `/task/${id}`, 'the task page')
    await r.unmount()
  })

  it('the page preference still opens the task page', async () => {
    await setTaskOpen('page')
    history.replaceState(null, '', '/day/2026-10-14')
    const id = await createTask({ title: 'Call the bank', due: { date: '2026-10-14', time: '15:00' }, estimate_minutes: 30 })
    const r2 = await render(<><CalendarView mode="day" /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!r2.container.querySelector(`[data-block="${id}"]`), 'the block')
    await mouseClick(r2.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => location.pathname === `/task/${id}`, 'the task page')
    expect(docked()).toBeNull()
    await r2.unmount()
  })
})
