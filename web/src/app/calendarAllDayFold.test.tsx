// @vitest-environment happy-dom
// Folding the all-day section of Day and Week (OpenSpec change calendar-allday-fold): one row of
// counts, kept on this device, still the lane's drop target, shown while one of its items is selected.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { getTask } from '../lib/localData'
import { createTask, resetDeviceId } from '../lib/ops'
import { click, render, waitFor } from '../ui/test-utils'
import { ALL_DAY_FOLD_KEY } from './calendar/allDayFold'
import { DEFAULT_SCALE } from '../lib/gridScale'
import { CalendarView } from './CalendarView'
import { resetPanel } from './panel'

const DAY = '2026-10-14'
const y = (minutes: number) => minutes * DEFAULT_SCALE

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 8, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  resetPanel()
})

const toggle = () => document.querySelector<HTMLElement>('[data-all-day-fold]')!
const folded = (date: string) => document.querySelector<HTMLElement>(`[data-all-day-folded="${date}"]`)

describe('folding the all-day section', () => {
  it('a busy day folds to its count, empty days to nothing; the choice is kept and shared with Day', async () => {
    for (let i = 0; i < 9; i++) await createTask({ title: `Errand ${i}`, due: { date: DAY } })
    const week = await render(<CalendarView mode="week" />)
    await waitFor(() => !!document.querySelector(`[data-drop-lane="${DAY}"] [data-lane-task]`), 'the lane')
    expect(toggle().getAttribute('aria-expanded')).toBe('true')
    await click(toggle())
    await waitFor(() => !!folded(DAY), 'folded')
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(folded(DAY)!.querySelector('[data-folded-count]')?.textContent).toBe('9')
    expect(folded('2026-10-13')!.querySelector('[data-folded-count]')).toBeNull()
    expect(document.querySelector('[data-lane-task]')).toBeNull()
    expect(localStorage.getItem(ALL_DAY_FOLD_KEY)).toBe('closed')
    await week.unmount()
    const day = await render(<CalendarView mode="day" />)
    await waitFor(() => !!folded(DAY), 'Day folded too')
    await click(toggle())
    await waitFor(() => !!document.querySelector(`[data-drop-lane="${DAY}"] [data-lane-task]`), 'shown again')
    await day.unmount()
  })

  it('a block dropped on a folded row leaves the grid for that day; the choice stays folded', async () => {
    const id = await createTask({ title: 'Write the report', due: { date: DAY, time: '10:00' }, estimate_minutes: 60 })
    localStorage.setItem(ALL_DAY_FOLD_KEY, 'closed')
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => !!r.container.querySelector(`[data-block="${id}"]`) && !!folded(DAY), 'the block and the folded row')
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON() {} }) as DOMRect
      if (this.hasAttribute('data-block')) return box(y(10 * 60), y(60))
      return box(0, y(24 * 60))
    })
    document.elementFromPoint = () => folded(DAY)!
    const el = r.container.querySelector(`[data-block="${id}"]`)!
    const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 50 }
    await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientY: y(10 * 60 + 10) })) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: y(10 * 60 + 16) })) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 5 })) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: 5 })) })
    await waitFor(async () => (await getTask(id))?.due?.time === undefined, 'unscheduled')
    expect((await getTask(id))?.due?.date).toBe(DAY)
    // Selected after the drop, the task shows in its section; the kept choice is still folded.
    expect(localStorage.getItem(ALL_DAY_FOLD_KEY)).toBe('closed')
    await r.unmount()
  })

  it('the whole folded day cell takes the drop, and a dropped occurrence of a repeating task shows', async () => {
    await createTask({ title: 'Water the plants', due: { date: DAY, time: '10:00' }, estimate_minutes: 30, recurrence: 'every day' })
    localStorage.setItem(ALL_DAY_FOLD_KEY, 'closed')
    const NEXT = '2026-10-15'
    const r = await render(<CalendarView mode="week" />)
    const block = () => r.container.querySelector<HTMLElement>(`[data-drop-day="${NEXT}"] [data-projected]`)
    await waitFor(() => !!block() && !!folded(NEXT), 'the projected block and the folded header')
    // The drop target is the day's whole header cell, not only its text line.
    expect(folded(NEXT)!.hasAttribute('data-day-header')).toBe(true)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON() {} }) as DOMRect
      if (this.hasAttribute('data-projected')) return box(y(10 * 60), y(30))
      return box(0, y(24 * 60))
    })
    document.elementFromPoint = () => folded(NEXT)!
    const el = block()!
    const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 50 }
    await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientY: y(10 * 60 + 5) })) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: y(10 * 60 + 11) })) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 5 })) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: 5 })) })
    await waitFor(() => !!document.querySelector(`[data-drop-lane="${NEXT}"] [data-lane-task]`), 'the occurrence shown in its lane')
    expect(localStorage.getItem(ALL_DAY_FOLD_KEY)).toBe('closed')
    await r.unmount()
  })

  it('stays shown while one of its tasks is selected, and folds when the selection leaves', async () => {
    const lane = await createTask({ title: 'Call the bank', due: { date: DAY } })
    const timed = await createTask({ title: 'Standup', due: { date: DAY, time: '09:00' }, estimate_minutes: 30 })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => !!document.querySelector(`[data-lane-task="${lane}"]`), 'the lane')
    await click(document.querySelector<HTMLElement>(`[data-lane-task="${lane}"]`)!)
    await click(toggle())
    expect(document.querySelector(`[data-lane-task="${lane}"]`)).not.toBeNull()
    expect(folded(DAY)).toBeNull()
    await click(r.container.querySelector<HTMLElement>(`[data-block="${timed}"]`)!)
    await waitFor(() => !!folded(DAY), 'folded once the selection leaves')
    await r.unmount()
  })

  it('on a phone the section folds to one count, and inside a shown section the lane keeps its own fold', async () => {
    const original = window.matchMedia
    window.matchMedia = ((media: string) => ({ matches: true, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true })) as typeof window.matchMedia
    try {
      for (let i = 0; i < 5; i++) await createTask({ title: `Errand ${i}`, due: { date: DAY } })
      await createTask({ title: 'Passport', due: { date: DAY }, deadline: DAY })
      const r = await render(<CalendarView mode="day" />)
      await waitFor(() => !!document.querySelector(`[data-lane-toggle="${DAY}"]`), 'the lane folded behind its header')
      await click(toggle())
      await waitFor(() => !!folded(DAY), 'the section folded')
      expect(folded(DAY)!.querySelector('[data-folded-count]')?.textContent).toBe('6')
      expect(document.querySelector('[data-lane-region]')).toBeNull()
      await click(toggle())
      await waitFor(() => !!document.querySelector(`[data-lane-toggle="${DAY}"]`), 'the lane fold back inside')
      await r.unmount()
    } finally {
      window.matchMedia = original
    }
  })

  it('the toggle keeps keyboard focus when folding switches the header layout', async () => {
    const original = window.matchMedia
    window.matchMedia = ((media: string) => ({ matches: true, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true })) as typeof window.matchMedia
    try {
      for (let i = 0; i < 5; i++) await createTask({ title: `Errand ${i}`, due: { date: DAY } })
      const r = await render(<CalendarView mode="day" />)
      await waitFor(() => !!document.querySelector(`[data-lane-toggle="${DAY}"]`), 'the compact layout')
      for (const state of ['false', 'true']) {
        toggle().focus()
        await click(toggle())
        await waitFor(() => toggle().getAttribute('aria-expanded') === state, `expanded ${state}`)
        expect(document.activeElement).toBe(toggle())
      }
      await r.unmount()
    } finally {
      window.matchMedia = original
    }
  })
})
