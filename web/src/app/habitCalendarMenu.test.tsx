// @vitest-environment happy-dom
// A habit's menu on the calendar (fork: habit-calendar-menu): the habit's own block
// offers what its check button does, Open and Move to…; a projected habit day
// offers the tiny version too. Right-click, Shift+F10 or a finger's long press.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { setDateTime } from '../lib/dates'
import { occurrenceId } from '../lib/ids'
import { createTask, resetDeviceId, updateTask } from '../lib/ops'
import { click, flush, render, waitFor } from '../ui/test-utils'
import { hideBulkToast } from './bulk/toastStore'
import { CalendarView } from './CalendarView'
import { resetPanel } from './panel'
import { openedTask, resetTaskPage } from './taskPage.testkit'

beforeEach(async () => {
  resetTaskPage()
  vi.useFakeTimers({ toFake: ['Date'] })
  // Monday 12 October 2026.
  vi.setSystemTime(new Date(2026, 9, 12, 9, 0))
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'MD', hour12: false, weekStart: 1 })
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  hideBulkToast()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
  resetPanel()
})

const item = (id: string) => document.querySelector<HTMLElement>(`[data-occurrence-action="${id}"]`)
const items = () => [...document.querySelectorAll<HTMLElement>('[data-occurrence-action]')].map((e) => e.getAttribute('data-occurrence-action'))
const rightClick = (el: Element) => act(async () => { el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })) })

async function habit(over: Record<string, unknown> = {}) {
  const id = await createTask({ title: 'Stretch', due: { date: '2026-10-12', time: '18:00' }, recurrence: 'every day', estimate_minutes: 30 })
  await updateTask(id, { habit: true, ...over })
  return id
}

async function week(id: string) {
  const r = await render(<CalendarView mode="week" date="2026-10-12" />)
  await waitFor(() => !!r.container.querySelector(`[data-drop-day="2026-10-12"] [data-block="${id}"]`) && !!r.container.querySelector('[data-drop-day="2026-10-13"] [data-projected]'), 'the habit and its projections')
  return r
}

describe('The habit\'s own block', () => {
  it('right-click lists Check in, the tiny version, Skip this day, Open and Move to…; Check in logs today', async () => {
    const id = await habit()
    const r = await week(id)
    await rightClick(r.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => item('done') !== null, 'the menu')
    expect(items()).toEqual(['done', 'tiny', 'skip', 'open', 'move'])
    await click(item('done')!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(id, '2026-10-12')))?.completed_at, 'today checked in')
    await r.unmount()
  })

  it('the tiny version logs today as tiny', async () => {
    const id = await habit()
    const r = await week(id)
    await rightClick(r.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => item('tiny') !== null, 'the menu')
    await click(item('tiny')!)
    await waitFor(async () => (await db.tasks.get(occurrenceId(id, '2026-10-12')))?.tiny === true, 'a tiny record')
    await r.unmount()
  })

  it('Move to… moves today\'s occurrence alone', async () => {
    const id = await habit()
    const r = await week(id)
    await rightClick(r.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => item('move') !== null, 'the menu')
    await click(item('move')!)
    await waitFor(() => document.querySelector('[data-move-occurrence]') !== null, 'the dialog')
    const form = document.querySelector<HTMLFormElement>('[data-move-occurrence]')!
    const date = form.querySelector<HTMLInputElement>('input[type="date"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(date, '2026-10-14')
      date.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => { form.requestSubmit() })
    await waitFor(async () => (await db.tasks.get(occurrenceId(id, '2026-10-12')))?.due?.date === '2026-10-14', 'the moved record')
    expect((await db.tasks.get(id))?.recurrence).toBe('every day')
    await r.unmount()
  })

  it('an amount habit offers Add, Subtract and Set amount', async () => {
    const id = await habit({ habit_amount: 3 })
    const r = await week(id)
    await rightClick(r.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => item('subtract') !== null, 'the menu')
    expect(items()).toEqual(['add', 'subtract', 'set', 'open', 'move'])
    await r.unmount()
  })

  it('a finger\'s long press lifts the block to drag, never opens the menu', async () => {
    const id = await habit()
    const r = await week(id)
    const block = r.container.querySelector(`[data-block="${id}"]`)!
    await act(async () => { block.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 3, pointerType: 'touch', isPrimary: true, button: 0, clientX: 10, clientY: 10 })) })
    await waitFor(() => r.container.querySelector(`[data-block="${id}"]`)!.className.includes('opacity-40'), 'the lifted block', 2000)
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- past the menu's hold time (500 ms): the absence of the menu is the behaviour under test
    await act(async () => { await new Promise((res) => setTimeout(res, 300)) })
    expect(items()).toEqual([])
    await act(async () => { window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 3, pointerType: 'touch', clientX: 10, clientY: 10 })) })
    await r.unmount()
  })

  it('a finger\'s double tap opens the menu, not the panel; one tap only selects', async () => {
    const id = await habit()
    const r = await week(id)
    const tap = () => act(async () => { r.container.querySelector(`[data-block="${id}"]`)!.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch', clientX: 10, clientY: 10 })) })
    await tap()
    await flush()
    expect(items()).toEqual([])
    await tap()
    await waitFor(() => item('done') !== null, 'the menu')
    expect(openedTask()).toBeNull()
    await r.unmount()
  })

  it('a mouse double-click still opens the habit', async () => {
    const id = await habit()
    const r = await week(id)
    await act(async () => { r.container.querySelector(`[data-block="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true })) })
    await waitFor(() => openedTask() === id, 'the habit opened')
    expect(items()).toEqual([])
    await r.unmount()
  })

  it('a plain task\'s block opens no menu', async () => {
    const id = await createTask({ title: 'Dentist', due: { date: '2026-10-12', time: '11:00' }, estimate_minutes: 30 })
    const r = await render(<CalendarView mode="week" date="2026-10-12" />)
    await waitFor(() => !!r.container.querySelector(`[data-block="${id}"]`), 'the block')
    await rightClick(r.container.querySelector(`[data-block="${id}"]`)!)
    await flush()
    expect(items()).toEqual([])
    await r.unmount()
  })
})

describe('A projected habit day', () => {
  it('offers Log the tiny version, which logs that day as tiny', async () => {
    const id = await habit()
    const r = await week(id)
    await rightClick(r.container.querySelector('[data-drop-day="2026-10-13"] [data-projected]')!)
    await waitFor(() => item('tiny') !== null, 'the menu')
    expect(items()).toEqual(['open', 'complete', 'tiny', 'skip', 'move', 'end-from'])
    await click(item('tiny')!)
    await waitFor(async () => (await db.tasks.get(occurrenceId(id, '2026-10-13')))?.tiny === true, 'a tiny record')
    await r.unmount()
  })

  it('an amount habit offers neither Complete nor the tiny version', async () => {
    const id = await habit({ habit_amount: 3 })
    const r = await week(id)
    await rightClick(r.container.querySelector('[data-drop-day="2026-10-13"] [data-projected]')!)
    await waitFor(() => item('skip') !== null, 'the menu')
    expect(items()).toEqual(['open', 'skip', 'move', 'end-from'])
    await r.unmount()
  })
})
