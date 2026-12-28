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
import { instanceId } from '../lib/habitInstances'
import { habitExtraReminderId, habitReminderId } from '../lib/habitReminders'
import { planTimesReminders } from '../lib/habitTimes'
import { createTask, mutateMany, resetDeviceId, updateTask } from '../lib/ops'
import { checkIn, skipToday } from '../lib/habitActions'
import { checkInInstance, placeHabit } from '../lib/habitInstanceActions'
import { click, flush, minWidthPx, render, type, waitFor } from '../ui/test-utils'
import { hideBulkToast } from './bulk/toastStore'
import { CalendarView } from './CalendarView'
import { DEFAULT_SCALE } from '../lib/gridScale'
import { resetPanel } from './panel'
import { setCalendarProjections } from './calendar/projectionSwitches'
import { openedTask, resetTaskPage } from './taskPage.testkit'

/** The task opened: its page, or docked beside the calendar on a wide screen (calm-panel-room). */
const opened = () => openedTask() ?? new URLSearchParams(location.search).get('task')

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
  vi.restoreAllMocks()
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
  it('on a later day offers only Skip this day and Mark as failed; Skip skips that day and leaves today alone (habit-skip-ahead)', async () => {
    // Gym, 4 a week, checked in today: it stands on tomorrow at 08:00.
    const id = await createTask({ title: 'Gym', due: { date: '2026-10-13', time: '08:00' }, recurrence: 'every day', estimate_minutes: 60 })
    await updateTask(id, { habit: true, habit_target: 4, habit_period: 'week' })
    const r = await render(<CalendarView mode="week" date="2026-10-12" />)
    await waitFor(() => !!r.container.querySelector(`[data-drop-day="2026-10-13"] [data-block="${id}"]`), 'tomorrow\'s block')
    await rightClick(r.container.querySelector(`[data-drop-day="2026-10-13"] [data-block="${id}"]`)!)
    await waitFor(() => item('skip') !== null, 'the menu')
    expect(items()).toEqual(['skip', 'failed', 'open', 'move'])
    await click(item('skip')!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(id, '2026-10-13')))?.skipped, 'tomorrow skipped')
    expect(await db.tasks.get(occurrenceId(id, '2026-10-12'))).toBeUndefined()
    expect((await db.tasks.get(id))!.due!.date).toBe('2026-10-14')
    await r.unmount()
  })

  it('right-click lists Check in, the tiny version, Skip this day, Open and Move to…; Check in logs today', async () => {
    const id = await habit()
    const r = await week(id)
    await rightClick(r.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => item('done') !== null, 'the menu')
    expect(items()).toEqual(['done', 'tiny', 'skip', 'failed', 'open', 'move'])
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

  it.each(['block', 'overlap', 'agenda'])('Move to… changes only the displayed time of an overdue placement in the %s', async surface => {
    const due = { date: '2026-10-10' }
    const id = await habit({ due })
    await placeHabit(id, '11:15')
    if (surface === 'agenda') {
      const original = window.matchMedia.bind(window)
      vi.spyOn(window, 'matchMedia').mockImplementation(q => {
        const media = original(q)
        Object.defineProperty(media, 'matches', { value: minWidthPx(q) <= 390 })
        return media
      })
    }
    if (surface === 'overlap') {
      for (let i = 0; i < 4; i++) await createTask({ title: `Meeting ${i}`, due: { date: '2026-10-12', time: '11:00' }, estimate_minutes: 60 })
    }
    const r = await render(<CalendarView mode={surface === 'block' ? 'day' : 'week'} />)
    if (surface === 'overlap') {
      await waitFor(() => !!r.container.querySelector('[data-overflow]'))
      await click(r.container.querySelector('[data-overflow]')!)
    }
    const selector = surface === 'agenda' ? `[data-agenda-task="${id}"]` : surface === 'overlap' ? '[data-drag-id="calendar-overflow-task"]' : `[data-block="${id}"]`
    const row = () => [...r.container.querySelectorAll(selector)].find(el => el.textContent?.includes('Stretch'))
    await waitFor(() => !!row())
    await rightClick(row()!)
    await waitFor(() => !!item('move'))
    await click(item('move')!)
    await waitFor(() => !!document.querySelector('[data-move-occurrence]'))
    const form = document.querySelector<HTMLFormElement>('[data-move-occurrence]')!
    const date = form.querySelector<HTMLInputElement>('input[type=date]')!
    const time = form.querySelector<HTMLInputElement>('input[type=time]')!
    expect(date.value).toBe('2026-10-12')
    expect(date.disabled).toBe(true)
    expect(time.value).toBe('11:15')
    await type(time, '13:45')
    await act(async () => { form.requestSubmit() })
    await waitFor(async () => (await db.habitInstances.get(instanceId(id, '2026-10-12', '')))?.moved_to === '13:45')
    expect((await db.tasks.get(id))?.due).toEqual(due)
    expect(await db.tasks.where('series_id').equals(id).count()).toBe(0)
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

  it('one tap on a habit block opens the habit', async () => {
    const id = await habit()
    const r = await week(id)
    await act(async () => { r.container.querySelector(`[data-block="${id}"]`)!.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch', clientX: 10, clientY: 10 })) })
    await waitFor(() => opened() === id, 'the habit opened')
    expect(items()).toEqual([])
    await r.unmount()
  })

  it('a finger\'s still hold opens the menu where it lifts and moves nothing (calendar-open-fixes)', async () => {
    const id = await habit()
    const r = await week(id)
    const top = (min: number) => min * DEFAULT_SCALE
    // A grid whose column has scrolled an hour since the press: a drop on release would move the habit to 19:00.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const box = (t: number, h: number) => ({ top: t, bottom: t + h, height: h, left: 0, right: 100, width: 100, x: 0, y: t, toJSON() {} }) as DOMRect
      return this.hasAttribute('data-block') ? box(top(18 * 60), top(30)) : box(-top(60), top(24 * 60))
    })
    document.elementFromPoint = () => document.querySelector<HTMLElement>('[data-drop-day="2026-10-12"]')
    const block = r.container.querySelector<HTMLElement>(`[data-block="${id}"]`)!
    const at = { bubbles: true, pointerId: 4, pointerType: 'touch', isPrimary: true, button: 0, clientX: 10, clientY: top(18 * 60) + 5 }
    await act(async () => { block.dispatchEvent(new PointerEvent('pointerdown', at)) })
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- past the still-hold time (450 ms): a hold is measured in time
    await act(async () => { await new Promise((res) => setTimeout(res, 500)) })
    await act(async () => { block.dispatchEvent(new PointerEvent('pointerup', at)) })
    await waitFor(() => item('done') !== null, 'the menu')
    await flush()
    expect((await db.habitInstances.toArray()).filter((x) => x.series_id === id && x.moved_to)).toEqual([])
    expect(r.container.querySelector<HTMLElement>(`[data-block="${id}"]`)!.style.top).toBe(`${top(18 * 60)}px`)
    vi.restoreAllMocks()
    await r.unmount()
  })

  it('a finger that moved away and back is a drag, not a still hold: no menu (calendar-open-fixes)', async () => {
    const id = await habit()
    const r = await week(id)
    const block = r.container.querySelector<HTMLElement>(`[data-block="${id}"]`)!
    const at = { bubbles: true, pointerId: 6, pointerType: 'touch', isPrimary: true, button: 0, clientX: 10, clientY: 10 }
    await act(async () => { block.dispatchEvent(new PointerEvent('pointerdown', at)) })
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- past the lift and still-hold times
    await act(async () => { await new Promise((res) => setTimeout(res, 500)) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...at, clientY: 60 })) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', at)) })
    await act(async () => { block.dispatchEvent(new PointerEvent('pointerup', at)) })
    await flush()
    expect(items()).toEqual([])
    await r.unmount()
  })

  it('a mouse double-click still opens the habit', async () => {
    const id = await habit()
    const r = await week(id)
    await act(async () => { r.container.querySelector(`[data-block="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true })) })
    await waitFor(() => opened() === id, 'the habit opened')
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
    expect(items()).toEqual(['open', 'complete', 'tiny', 'skip', 'failed', 'move', 'end-from'])
    await click(item('tiny')!)
    await waitFor(async () => (await db.tasks.get(occurrenceId(id, '2026-10-13')))?.tiny === true, 'a tiny record')
    await r.unmount()
  })

  it('an amount habit offers neither Complete nor the tiny version', async () => {
    const id = await habit({ habit_amount: 3 })
    const r = await week(id)
    await rightClick(r.container.querySelector('[data-drop-day="2026-10-13"] [data-projected]')!)
    await waitFor(() => item('skip') !== null, 'the menu')
    expect(items()).toEqual(['open', 'skip', 'failed', 'move', 'end-from'])
    await r.unmount()
  })
})

// A habit made of instances (habit-times D6, D4): a block per instance; today's act on their own instance.
describe('A habit\'s instance blocks', () => {
  const T = '2026-10-12'
  const block = (id: string, time: string, date = T) => document.querySelector<HTMLElement>(`[data-projected="proj:${id}:${date}~${time.replace(':', '')}"]`)
  const record = (id: string, time: string) => db.habitInstances.get(instanceId(id, T, time))

  async function instanceHabit(mode: 'week' | 'day' = 'week') {
    const id = await createTask({ title: 'Stretch', due: { date: T, time: '09:00' }, recurrence: 'every day', estimate_minutes: 30 })
    await updateTask(id, { habit: true, habit_times: ['09:00', '13:00'] })
    const r = await render(<CalendarView mode={mode} date={T} />)
    await waitFor(() => !!block(id, '13:00') && !!block(id, '09:00'), 'the instance blocks')
    return { id, r }
  }

  it('draws a block per instance in place of the habit\'s own block; later days at the set times', async () => {
    const { id, r } = await instanceHabit()
    expect(r.container.querySelector(`[data-block="${id}"]`)).toBeNull()
    expect(block(id, '09:00', '2026-10-13')).not.toBeNull()
    expect(block(id, '13:00', '2026-10-13')).not.toBeNull()
    await r.unmount()
  })

  it('right-click: Check in checks in that instance alone, and its block is drawn completed', async () => {
    const { id, r } = await instanceHabit()
    await rightClick(block(id, '13:00')!)
    await waitFor(() => item('done') !== null, 'the menu')
    expect(items()).toEqual(['done', 'tiny', 'skip', 'open', 'move'])
    await click(item('done')!)
    await waitFor(async () => (await record(id, '13:00'))?.outcome === 'done', 'the instance checked in')
    expect(await record(id, '09:00')).toBeUndefined()
    await waitFor(() => block(id, '13:00')?.hasAttribute('data-instance-done') === true, 'a completed block')
    await r.unmount()
  })

  it('Log the tiny version and Skip this instance act on that instance; a skipped block is struck through', async () => {
    const { id, r } = await instanceHabit()
    await rightClick(block(id, '09:00')!)
    await waitFor(() => item('tiny') !== null, 'the menu')
    await click(item('tiny')!)
    await waitFor(async () => (await record(id, '09:00'))?.outcome === 'tiny', 'a tiny instance')
    await rightClick(block(id, '13:00')!)
    await waitFor(() => item('skip')?.textContent?.includes('Skip this instance') === true, 'the menu')
    await click(item('skip')!)
    await waitFor(async () => (await record(id, '13:00'))?.outcome === 'skipped', 'a skipped instance')
    await waitFor(() => block(id, '13:00')?.hasAttribute('data-instance-skipped') === true, 'a struck-through block')
    await r.unmount()
  })

  it('Move to… picks a time on the same day only', async () => {
    const { id, r } = await instanceHabit()
    await rightClick(block(id, '13:00')!)
    await waitFor(() => item('move') !== null, 'the menu')
    await click(item('move')!)
    await waitFor(() => document.querySelector('[data-move-occurrence]') !== null, 'the dialog')
    const form = document.querySelector<HTMLFormElement>('[data-move-occurrence]')!
    expect(form.querySelector<HTMLInputElement>('input[type="date"]')?.disabled).toBe(true)
    const time = form.querySelector<HTMLInputElement>('input[type="time"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(time, '15:00')
      time.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => { form.requestSubmit() })
    await waitFor(async () => (await record(id, '13:00'))?.moved_to === '15:00', 'the moved instance')
    await waitFor(() => block(id, '13:00')?.style.top === `${15 * 60 * DEFAULT_SCALE}px`, 'the block at its new time')
    await r.unmount()
  })

  // Review fix: a day kept or skipped as a whole writes no instance records; its blocks are still drawn, in its state.
  it('Skip this day (the whole day) draws every instance struck through', async () => {
    const { id, r } = await instanceHabit('day')
    await act(async () => { await skipToday(id) })
    await waitFor(() => block(id, '09:00')?.hasAttribute('data-instance-skipped') === true && block(id, '13:00')?.hasAttribute('data-instance-skipped') === true, 'two struck-through blocks')
    expect(await db.habitInstances.count()).toBe(0)
    await r.unmount()
  })

  // C11: a whole-day skip after a partial check-in strikes through the remaining instances; the one checked in stays done.
  it('Skip this day after one instance is checked in draws the rest struck through and not actionable', async () => {
    const { id, r } = await instanceHabit('day')
    await act(async () => { await checkInInstance(id, '09:00') })
    await act(async () => { await skipToday(id) })
    await waitFor(() => block(id, '13:00')?.hasAttribute('data-instance-skipped') === true, 'the rest struck through')
    expect(block(id, '13:00')!.hasAttribute('data-projection-movable')).toBe(false)
    expect(block(id, '09:00')!.hasAttribute('data-instance-done')).toBe(true)
    expect(block(id, '09:00')!.hasAttribute('data-instance-skipped')).toBe(false)
    await rightClick(block(id, '13:00')!)
    await waitFor(() => item('open') !== null, 'the menu')
    expect(items()).toEqual(['open'])
    await r.unmount()
  })

  it('a whole-day check-in without instance records (an older device) draws every instance completed', async () => {
    const id = await createTask({ title: 'Stretch', due: { date: T, time: '09:00' }, recurrence: 'every day', estimate_minutes: 30 })
    await updateTask(id, { habit: true })
    await checkIn(id, false)
    await updateTask(id, { habit_times: ['09:00', '13:00'] })
    const r = await render(<CalendarView mode="day" date={T} />)
    await waitFor(() => block(id, '09:00')?.hasAttribute('data-instance-done') === true && block(id, '13:00')?.hasAttribute('data-instance-done') === true, 'two completed blocks')
    expect(await db.habitInstances.count()).toBe(0)
    await r.unmount()
  })

  it('a series left on yesterday still draws today\'s instances, movable', async () => {
    const id = await createTask({ title: 'Stretch', due: { date: '2026-10-11', time: '09:00' }, recurrence: 'every day', estimate_minutes: 30 })
    await updateTask(id, { habit: true, habit_times: ['09:00', '13:00'] })
    const r = await render(<CalendarView mode="day" date={T} />)
    await waitFor(() => block(id, '09:00')?.hasAttribute('data-projection-movable') === true && block(id, '13:00')?.hasAttribute('data-projection-movable') === true, 'today\'s actionable blocks')
    await r.unmount()
  })

  // C7/C15: with the switch off the habit's own block is drawn; its menu acts on the next instance, never the whole day (D3, D6).
  it('Show repeating occurrences off: the habit\'s own block checks in the next instance, not the whole day', async () => {
    setCalendarProjections(false)
    try {
      const id = await createTask({ title: 'Stretch', due: { date: T, time: '09:00' }, recurrence: 'every day', estimate_minutes: 30 })
      await updateTask(id, { habit: true, habit_times: ['09:00', '13:00'] })
      const r = await render(<CalendarView mode="day" date={T} />)
      await waitFor(() => !!r.container.querySelector(`[data-block="${id}"]`), 'the habit\'s own block')
      await rightClick(r.container.querySelector(`[data-block="${id}"]`)!)
      await waitFor(() => item('done') !== null, 'the menu')
      expect(item('done')!.textContent).toContain('Check in next')
      await click(item('done')!)
      await waitFor(async () => (await record(id, '09:00'))?.outcome === 'done', 'the next instance checked in')
      expect(await record(id, '13:00')).toBeUndefined()
      expect(await db.tasks.get(occurrenceId(id, T))).toBeUndefined()
      await r.unmount()
    } finally {
      setCalendarProjections(true)
    }
  })

  it('one tap on an instance opens its habit and a still hold opens its menu', async () => {
    const { id, r } = await instanceHabit()
    await act(async () => { block(id, '13:00')!.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch', clientX: 10, clientY: 10 })) })
    await waitFor(() => opened() === id, 'the instance opened')
    expect(items()).toEqual([])
    const el = block(id, '13:00')!
    await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 5, pointerType: 'touch', isPrimary: true, button: 0, clientX: 10, clientY: 10 })) })
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- past the still-hold time (450 ms): a hold is measured in time
    await act(async () => { await new Promise((res) => setTimeout(res, 500)) })
    await act(async () => { el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 5, pointerType: 'touch', isPrimary: true, button: 0, clientX: 10, clientY: 10 })) })
    await waitFor(() => item('done') !== null, 'the menu')
    expect(items()).toEqual(['done', 'tiny', 'skip', 'open', 'move'])
    await click(item('done')!)
    await waitFor(async () => (await record(id, '13:00'))?.outcome === 'done', 'the instance checked in')
    await r.unmount()
  })

  describe('a drag', () => {
    const y = (minutes: number) => minutes * DEFAULT_SCALE
    function layout(start: number, over: string) {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON() {} }) as DOMRect
        if (this.hasAttribute('data-projected') || this.hasAttribute('data-block')) return box(y(start), y(30))
        return box(0, y(24 * 60))
      })
      document.elementFromPoint = () => document.querySelector<HTMLElement>(`[data-drop-day="${over}"]`)
    }
    async function drag(el: Element, fromY: number, toY: number) {
      const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 50 }
      await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientY: fromY })) })
      await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: fromY + 6 })) })
      await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: toY })) })
      await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: toY })) })
    }
    afterEach(() => { vi.restoreAllMocks() })

    it('moves a reminder-only block over a slot, keeping the first reminder intact', async () => {
      const id = await habit()
      await mutateMany(planTimesReminders(id, { date: T, time: '18:00' }, ['18:00', '20:00'], 0, [], Date.now()))
      const r = await week(id)
      await waitFor(() => !!block(id, '20:00'), 'the later reminder')
      layout(20 * 60, T)
      const slot = document.createElement('div')
      slot.dataset.dropSlot = 'slot'
      r.container.querySelector(`[data-drop-day="${T}"]`)!.append(slot)
      document.elementFromPoint = () => slot
      await drag(block(id, '20:00')!, y(20 * 60) + 1, y(19 * 60) + 1)
      await waitFor(() => block(id, '20:00')?.style.top === `${y(19 * 60)}px`, 'the moved reminder')
      expect((await db.reminders.get(habitReminderId(id)))?.fire_at).toBe(new Date(2026, 9, 12, 18).getTime())
      expect((await db.reminders.get(habitExtraReminderId(id, 1)))?.fire_at).toBe(new Date(2026, 9, 12, 19).getTime())
      await r.unmount()
    })

    it('moves a single time for today alone, without enabling reminders', async () => {
      const id = await habit({ habit_times: ['18:00'] })
      const r = await week(id)
      const own = () => r.container.querySelector<HTMLElement>(`[data-block="${id}"]`)!
      layout(18 * 60, T)
      await drag(own(), y(18 * 60) + 10, y(16 * 60) + 10)
      await waitFor(() => own().style.top === `${y(16 * 60)}px`, 'the moved time')
      expect((await db.tasks.get(id))?.due?.time).toBe('18:00')
      expect(await db.reminders.where('task_id').equals(id).count()).toBe(0)
      await r.unmount()
    })

    // Ruling R12 (fork habit-calendar-menu): on touch a long press drags an instance block, a still hold opens its menu.
    it('a finger\'s long press lifts the block and moves that instance; no menu opens', async () => {
      const { id, r } = await instanceHabit('day')
      layout(13 * 60, T)
      const init = { bubbles: true, button: 0, pointerId: 4, pointerType: 'touch', isPrimary: true, clientX: 50 }
      await act(async () => { block(id, '13:00')!.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientY: y(13 * 60) + 1 })) })
      // eslint-disable-next-line test-hygiene/no-fixed-wait -- past the long press (350 ms) and the menu's hold (500 ms): the lift, not the menu, is under test
      await act(async () => { await new Promise((res) => setTimeout(res, 600)) })
      expect(items()).toEqual([])
      await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: y(16 * 60 + 30) + 1 })) })
      expect(r.container.querySelector('[data-cal-id="drag-ghost"]')?.textContent).toContain('16:30')
      await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: y(16 * 60 + 30) + 1 })) })
      await waitFor(async () => (await record(id, '13:00'))?.moved_to === '16:30', 'the moved instance')
      expect(items()).toEqual([])
      await r.unmount()
    })

    it('moves that instance within its day', async () => {
      const { id, r } = await instanceHabit('day')
      layout(13 * 60, T)
      await drag(block(id, '13:00')!, y(13 * 60) + 1, y(16 * 60 + 30) + 1)
      await waitFor(async () => (await record(id, '13:00'))?.moved_to === '16:30', 'the moved instance')
      expect((await db.tasks.get(id))?.due).toEqual({ date: T, time: '09:00' })
      await r.unmount()
    })

    it('dropped on another day it snaps back and writes nothing', async () => {
      const { id, r } = await instanceHabit()
      layout(13 * 60, '2026-10-14')
      await drag(block(id, '13:00')!, y(13 * 60) + 1, y(16 * 60) + 1)
      // The same drag on its own day lands (the control): the refused one never wrote 16:00.
      layout(13 * 60, T)
      await drag(block(id, '13:00')!, y(13 * 60) + 1, y(16 * 60 + 30) + 1)
      await waitFor(async () => (await record(id, '13:00'))?.moved_to === '16:30', 'the same-day move')
      const moves = (await db.outbox.toArray()).filter((o) => o.entity === 'habit_instance' && o.field === 'moved_to').map((o) => o.value)
      expect(moves).not.toContain('16:00')
      expect(await db.tasks.where('series_id').equals(id).count()).toBe(0)
      await r.unmount()
    })
  })
})

it('Mark as failed on a later day\'s block marks that day failed ahead of time (habit-skip-ahead)', async () => {
  const id = await createTask({ title: 'Run', due: { date: '2026-10-14', time: '07:00' }, recurrence: 'every wednesday', estimate_minutes: 30 })
  await updateTask(id, { habit: true })
  const r = await render(<CalendarView mode="week" date="2026-10-12" />)
  await waitFor(() => !!r.container.querySelector(`[data-drop-day="2026-10-14"] [data-block="${id}"]`), 'Wednesday\'s block')
  await rightClick(r.container.querySelector(`[data-drop-day="2026-10-14"] [data-block="${id}"]`)!)
  await waitFor(() => item('failed') !== null, 'the menu')
  await click(item('failed')!)
  await waitFor(async () => !!(await db.tasks.get(occurrenceId(id, '2026-10-14')))?.failed, 'Wednesday failed')
  expect((await db.tasks.get(id))!.due!.date).toBe('2026-10-21')
  await r.unmount()
})
