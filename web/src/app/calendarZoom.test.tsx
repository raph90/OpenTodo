// @vitest-environment happy-dom
// Ctrl/⌘ + wheel and a two-finger pinch zoom the Day/Week time grid, anchored on the pointer,
// and the height is remembered on the device.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GRID_PREFS_META_KEY, MAX_HOUR_PX } from '../lib/calendar'
import { db, getMeta, setMeta } from '../lib/db'
import { readGridPrefs } from '../lib/liveData'
import { getTask } from '../lib/localData'
import { createTask, resetDeviceId } from '../lib/ops'
import { createSlot } from '../lib/slots'
import { click, render, waitFor } from '../ui/test-utils'
import { anchoredScrollTop, DEFAULT_SCALE, MIN_SCALE, wheelScale } from '../lib/gridScale'
import { CalendarView } from './CalendarView'
import { HOLD_MS } from './calendar/hold'
import { resetPanel } from './panel'
import { resetTaskPage } from './taskPage.testkit'

const DATE = '2026-10-14'
const originalMedia = window.matchMedia

function viewport(width: number) {
  window.matchMedia = ((media: string) => ({
    matches: [...media.matchAll(/(min|max)-width:\s*([\d.]+)(px|rem)/g)].every((m) => {
      const px = Number(m[2]) * (m[3] === 'rem' ? 16 : 1)
      return m[1] === 'min' ? width >= px : width <= px
    }),
    media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true,
  })) as typeof window.matchMedia
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12))
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  resetTaskPage()
  localStorage.clear()
  viewport(1280)
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.matchMedia = originalMedia
  resetPanel()
})

const hourTop = () => document.querySelectorAll<HTMLElement>('[data-hour-label]')[1].style.top
const scroller = () => document.querySelector<HTMLElement>('[data-hour-gutter]')!.closest<HTMLElement>('.overflow-auto')!
function wheel(el: HTMLElement, deltaY: number, mods: { ctrlKey?: boolean; metaKey?: boolean } = {}) {
  const e = new WheelEvent('wheel', { deltaY, clientY: 300, bubbles: true, cancelable: true, ...mods })
  // happy-dom's WheelEvent drops ctrlKey/metaKey from its init (a browser keeps them): set them on the event.
  for (const [k, v] of Object.entries(mods)) Object.defineProperty(e, k, { value: v })
  act(() => { el.dispatchEvent(e) })
  return e
}

describe('calendar zoom (fork: calendar-zoom)', () => {
  it('keeps the upstream grid measures at the default scale', () => {
    expect(DEFAULT_SCALE).toBe(0.8)
  })
  it('Ctrl + wheel over the Week grid makes hours taller and blocks page zoom; a plain wheel only scrolls', async () => {
    const r = await render(<CalendarView mode="week" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    expect(hourTop()).toBe('48px')
    expect(document.querySelector<HTMLElement>('[data-hour-gutter]')!.style.height).toBe('1152px')
    const plain = wheel(scroller(), -100)
    expect(plain.defaultPrevented).toBe(false)
    expect(hourTop()).toBe('48px')
    const zoom = wheel(scroller(), -100, { ctrlKey: true })
    expect(zoom.defaultPrevented).toBe(true)
    await waitFor(() => parseFloat(hourTop()) > 48, 'taller hours')
    wheel(scroller(), -100, { metaKey: true })
    await waitFor(() => parseFloat(hourTop()) > 55, 'Cmd zooms too')
    await r.unmount()
  })
  it('Ctrl + wheel outside the grid is left to the browser', async () => {
    const r = await render(<CalendarView mode="week" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    const e = wheel(document.body, -100, { ctrlKey: true })
    expect(e.defaultPrevented).toBe(false)
    expect(hourTop()).toBe('48px')
    await r.unmount()
  })
  it('a two-finger pinch spreading to twice the distance doubles the hour height', async () => {
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    const el = scroller()
    const p = (type: string, id: number, y: number) => act(() => { el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: 100, clientY: y, bubbles: true })) })
    p('pointerdown', 1, 200); p('pointerdown', 2, 300)
    p('pointermove', 2, 400)
    p('pointerup', 2, 400); p('pointerup', 1, 200)
    await waitFor(() => hourTop() === '96px', 'doubled')
    await r.unmount()
  })
  it.each(['day', 'week'] as const)('keeps the initial pinch time in %s across redraws and starts fresh on the next pinch', async (mode) => {
    const r = await render(<CalendarView mode={mode} date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    const el = scroller()
    const gutter = el.querySelector<HTMLElement>('[data-hour-gutter]')!
    vi.spyOn(gutter, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, -el.scrollTop))
    el.scrollTop = 240
    const y = (hour: number) => gutter.getBoundingClientRect().top + hour * parseFloat(hourTop())
    const touch = (type: string, pointerId: number, clientY: number) => {
      el.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId, clientY, isPrimary: pointerId === 1, bubbles: true }))
    }
    // Day redraws between moves; Week receives the same spread in one batch.
    act(() => { touch('pointerdown', 1, 190); touch('pointerdown', 2, 290) })
    if (mode === 'day') {
      act(() => { touch('pointermove', 1, 140) })
      expect(hourTop()).toBe('72px')
      expect(y(10)).toBeCloseTo(240)
    }
    act(() => {
      if (mode === 'week') touch('pointermove', 1, 140)
      touch('pointermove', 2, 340)
      touch(mode === 'day' ? 'pointerup' : 'pointercancel', 2, 340)
      touch('pointerup', 1, 140)
    })
    expect(hourTop()).toBe('96px')
    expect(y(10)).toBeCloseTo(240)

    // A new pinch around 11:00, then back to its starting distance.
    act(() => { touch('pointerdown', 1, 236); touch('pointerdown', 2, 436); touch('pointermove', 1, 336) })
    expect(hourTop()).toBe('48px')
    expect(y(11)).toBeCloseTo(336)
    act(() => { touch('pointermove', 1, 236); touch('pointerup', 1, 236); touch('pointerup', 2, 436) })
    expect(hourTop()).toBe('96px')
    expect(y(11)).toBeCloseTo(336)
    await r.unmount()
  })
  it('fingers lifted outside the grid are let go: the next pinch still zooms (calendar-zoom follow-ups)', async () => {
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    const el = scroller()
    const p = (on: EventTarget, type: string, id: number, y: number) => act(() => { on.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1 || id === 3, clientX: 100, clientY: y, bubbles: true })) })
    p(el, 'pointerdown', 1, 200); p(el, 'pointerdown', 2, 300)
    p(document.body, 'pointerup', 2, 300); p(document.body, 'pointerup', 1, 200)
    p(el, 'pointerdown', 3, 200); p(el, 'pointerdown', 4, 300)
    p(el, 'pointermove', 4, 400)
    p(el, 'pointerup', 4, 400); p(el, 'pointerup', 3, 200)
    await waitFor(() => hourTop() === '96px', 'doubled')
    await r.unmount()
  })
  it('Safari zoom persists across visits without resetting other grid preferences', async () => {
    const a = await render(<CalendarView mode="week" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    scroller().dispatchEvent(new Event('gesturestart', { cancelable: true }))
    scroller().dispatchEvent(Object.assign(new Event('gesturechange', { cancelable: true }), { scale: 2, clientY: 300 }))
    await waitFor(() => parseFloat(hourTop()) === 96, 'zoomed')
    await waitFor(async () => (await readGridPrefs()).hourHeight === 96, 'the height saved')
    expect(await readGridPrefs()).toMatchObject({ hourHeight: 96, startHour: 6 })
    await a.unmount()
    const b = await render(<CalendarView mode="week" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]') && hourTop() === '96px', 'restored zoom')
    await b.unmount()
  })
  it('a second finger during a drag cancels the drag, it never drops', async () => {
    const id = await createTask({ title: 'Write the report', due: { date: DATE, time: '10:00' }, estimate_minutes: 60 })
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => r.container.querySelector(`[data-block="${id}"]`) !== null, 'the block')
    // The day column starts at y 0; the block sits where its minutes put it (as calendarResizeStart.test).
    const y = (minutes: number) => minutes * DEFAULT_SCALE
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON() {} }) as DOMRect
      if (this.hasAttribute('data-block')) return box(y(10 * 60), y(60))
      return box(0, y(24 * 60))
    })
    document.elementFromPoint = () => document.querySelector<HTMLElement>(`[data-drop-day="${DATE}"]`)
    const block = r.container.querySelector<HTMLElement>(`[data-block="${id}"]`)!
    const touch = (target: EventTarget, type: string, pointerId: number, clientY: number) =>
      act(async () => { target.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId, pointerType: 'touch', isPrimary: pointerId === 1, clientX: 50, clientY })) })
    // The floating label that follows a lifted drag.
    const label = () => [...document.querySelectorAll<HTMLElement>('[data-drag-label]')].find((el) => el.textContent?.endsWith('Write the report'))
    // One finger: a long press lifts the block, then it is carried three hours down.
    await touch(block, 'pointerdown', 1, y(10 * 60 + 30))
    await waitFor(() => !!label(), 'the long press lifts the block')
    await touch(window, 'pointermove', 1, y(13 * 60 + 30))
    expect(label()!.textContent).toBe('13:00 ·Write the report')
    // A second finger lands on the grid: a pinch, so the drag ends there, without dropping.
    await touch(scroller(), 'pointerdown', 2, y(15 * 60))
    expect(label()).toBeUndefined()
    await touch(window, 'pointerup', 2, y(15 * 60))
    await touch(window, 'pointerup', 1, y(13 * 60 + 30))
    expect((await getTask(id))?.due).toEqual({ date: DATE, time: '10:00' })
    await r.unmount()
  })
  it('wheel events that arrive before a re-render compound (a trackpad pinch is a burst of events)', async () => {
    const r = await render(<CalendarView mode="week" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    const fire = () => {
      const e = new WheelEvent('wheel', { deltaY: -100, clientY: 300, bubbles: true, cancelable: true })
      Object.defineProperty(e, 'ctrlKey', { value: true })
      Object.defineProperty(e, 'clientY', { value: 300 }) // happy-dom drops it from the init too
      scroller().dispatchEvent(e)
    }
    // The gutter sits 100 px above the pointer (y 300) at the original scale; the scroller starts at 500.
    const gutter = document.querySelector<HTMLElement>('[data-hour-gutter]')!
    vi.spyOn(gutter, 'getBoundingClientRect').mockReturnValue({ top: 100, bottom: 100, height: 0, left: 0, right: 0, width: 0, x: 0, y: 100, toJSON() {} } as DOMRect)
    scroller().scrollTop = 500
    act(() => { fire(); fire() }) // both before React renders
    const once = wheelScale(DEFAULT_SCALE, -100)
    const twice = wheelScale(once, -100)
    await waitFor(() => Math.abs(parseFloat(hourTop()) - twice * 60) < 1e-6, 'two steps')
    // The anchor is the minute under the pointer at the DOM's real (original) scale, kept across the burst.
    expect(scroller().scrollTop).toBeCloseTo(anchoredScrollTop(500, (300 - 100) / DEFAULT_SCALE, DEFAULT_SCALE, twice), 6)
    await r.unmount()
  })
  it('a second finger on a slot name (which stops pointerdown) still cancels the drag, it never drops (Z8)', async () => {
    const id = await createTask({ title: 'Write the report', due: { date: DATE, time: '10:00' }, estimate_minutes: 60 })
    const slot = (await createSlot({ date: DATE, start: '15:00', minutes: 120, title: 'Admin' })).id
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => !!r.container.querySelector(`[data-block="${id}"]`) && !!r.container.querySelector(`[data-slot-name="${slot}"]`), 'the block and the slot')
    const y = (minutes: number) => minutes * DEFAULT_SCALE
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON() {} }) as DOMRect
      if (this.hasAttribute('data-block')) return box(y(10 * 60), y(60))
      return box(0, y(24 * 60))
    })
    document.elementFromPoint = () => document.querySelector<HTMLElement>(`[data-drop-day="${DATE}"]`)
    const block = r.container.querySelector<HTMLElement>(`[data-block="${id}"]`)!
    const touch = (target: EventTarget, type: string, pointerId: number, clientY: number) =>
      act(async () => { target.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId, pointerType: 'touch', isPrimary: pointerId === 1, clientX: 50, clientY })) })
    const label = () => [...document.querySelectorAll<HTMLElement>('[data-drag-label]')].find((el) => el.textContent?.endsWith('Write the report'))
    await touch(block, 'pointerdown', 1, y(10 * 60 + 30))
    await waitFor(() => !!label(), 'the long press lifts the block')
    await touch(window, 'pointermove', 1, y(13 * 60 + 30))
    expect(label()!.textContent).toBe('13:00 ·Write the report')
    // The second finger lands on the slot's name, whose React handler stops the pointerdown.
    await touch(r.container.querySelector(`[data-slot-name="${slot}"]`)!, 'pointerdown', 2, y(15 * 60))
    expect(label()).toBeUndefined()
    await touch(window, 'pointerup', 2, y(15 * 60))
    await touch(window, 'pointerup', 1, y(13 * 60 + 30))
    expect((await getTask(id))?.due).toEqual({ date: DATE, time: '10:00' })
    await r.unmount()
  })
  it('a second finger landing on a block during a pinch never starts a drag (Z8)', async () => {
    const id = await createTask({ title: 'Write the report', due: { date: DATE, time: '10:00' }, estimate_minutes: 60 })
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => r.container.querySelector(`[data-block="${id}"]`) !== null, 'the block')
    const y = (minutes: number) => minutes * DEFAULT_SCALE
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON() {} }) as DOMRect
      if (this.hasAttribute('data-block')) return box(y(10 * 60), y(60))
      return box(0, y(24 * 60))
    })
    document.elementFromPoint = () => document.querySelector<HTMLElement>(`[data-drop-day="${DATE}"]`)
    const block = r.container.querySelector<HTMLElement>(`[data-block="${id}"]`)!
    const touch = (target: EventTarget, type: string, pointerId: number, clientY: number, isPrimary: boolean) =>
      act(async () => { target.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId, pointerType: 'touch', isPrimary, clientX: 50, clientY })) })
    const label = () => [...document.querySelectorAll<HTMLElement>('[data-drag-label]')].find((el) => el.textContent?.endsWith('Write the report'))
    // The first finger lands on empty grid; the second on the block, and stays still past a long press.
    await touch(r.container.querySelector(`[data-drop-day="${DATE}"]`)!, 'pointerdown', 1, y(16 * 60), true)
    await touch(block, 'pointerdown', 2, y(10 * 60 + 30), false)
    const t0 = performance.now()
    await waitFor(() => performance.now() - t0 > 450, 'longer than a long press')
    expect(label()).toBeUndefined()
    // The first finger moves (the pinch) and both lift: the task has not moved.
    await touch(window, 'pointermove', 1, y(13 * 60), true)
    await touch(window, 'pointerup', 1, y(13 * 60), true)
    await touch(window, 'pointerup', 2, y(10 * 60 + 30), false)
    expect((await getTask(id))?.due).toEqual({ date: DATE, time: '10:00' })
    await r.unmount()
  })
  it('a burst that ends on the rendered scale leaves no anchor behind: the next zoom anchors on its own pointer', async () => {
    const r = await render(<CalendarView mode="week" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    const fire = (deltaY: number, clientY: number) => {
      const e = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })
      Object.defineProperty(e, 'ctrlKey', { value: true })
      Object.defineProperty(e, 'clientY', { value: clientY })
      scroller().dispatchEvent(e)
    }
    act(() => { fire(10000, 300) }) // to the smallest scale
    await waitFor(() => hourTop() === `${MIN_SCALE * 60}px`, 'at the smallest')
    const gutter = document.querySelector<HTMLElement>('[data-hour-gutter]')!
    vi.spyOn(gutter, 'getBoundingClientRect').mockReturnValue({ top: 100, bottom: 100, height: 0, left: 0, right: 0, width: 0, x: 0, y: 100, toJSON() {} } as DOMRect)
    scroller().scrollTop = 500
    // Trackpad jitter at the limit: a little in, then out past the clamp, both before a render.
    act(() => { fire(-10, 300); fire(10000, 300) })
    await act(async () => {})
    expect(hourTop()).toBe(`${MIN_SCALE * 60}px`)
    expect(scroller().scrollTop).toBe(500)
    // A later zoom with the pointer at y 400 keeps its own minute in place.
    act(() => { fire(-100, 400) })
    const next = wheelScale(MIN_SCALE, -100)
    await waitFor(() => Math.abs(parseFloat(hourTop()) - next * 60) < 1e-6, 'one step in')
    expect(scroller().scrollTop).toBeCloseTo(anchoredScrollTop(500, (400 - 100) / MIN_SCALE, MIN_SCALE, next), 6)
    await r.unmount()
  })
  it('zooming out near the bottom anchors on the scrollTop read before the grid shrank, not the clamped one', async () => {
    const r = await render(<CalendarView mode="week" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    const el = scroller()
    const gutter = document.querySelector<HTMLElement>('[data-hour-gutter]')!
    vi.spyOn(gutter, 'getBoundingClientRect').mockReturnValue({ top: 100, bottom: 100, height: 0, left: 0, right: 0, width: 0, x: 0, y: 100, toJSON() {} } as DOMRect)
    // A browser clamps scrollTop to what the grid's height allows: a shorter grid lowers it on its own.
    let stored = 0
    const set: number[] = []
    Object.defineProperty(el, 'scrollTop', {
      configurable: true,
      get: () => Math.min(stored, parseFloat(document.querySelector<HTMLElement>('[data-hour-gutter]')!.style.height)),
      set: (v: number) => { stored = v; set.push(v) },
    })
    el.scrollTop = 1000 // near the bottom of the 1152 px grid
    const e = new WheelEvent('wheel', { deltaY: 10000, bubbles: true, cancelable: true })
    Object.defineProperty(e, 'ctrlKey', { value: true })
    Object.defineProperty(e, 'clientY', { value: 300 })
    act(() => { el.dispatchEvent(e) }) // to the smallest scale: the grid becomes 576 px
    await waitFor(() => hourTop() === `${MIN_SCALE * 60}px`, 'at the smallest')
    expect(set.at(-1)).toBeCloseTo(anchoredScrollTop(1000, (300 - 100) / DEFAULT_SCALE, DEFAULT_SCALE, MIN_SCALE), 6)
    await r.unmount()
  })
  it('a pinch on empty grid never opens "Add here": the first finger\'s long press ends when the second lands', async () => {
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => !!document.querySelector(`[data-drop-day="${DATE}"]`), 'the grid')
    const col = document.querySelector<HTMLElement>(`[data-drop-day="${DATE}"]`)!
    const touch = (type: string, pointerId: number, clientY: number) =>
      act(() => { col.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerId, pointerType: 'touch', isPrimary: pointerId === 1, clientX: 10, clientY })) })
    const menuItem = (name: string) => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((b) => b.textContent?.includes(name))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    touch('pointerdown', 1, 400)
    touch('pointerdown', 2, 500)
    act(() => { vi.advanceTimersByTime(HOLD_MS + 100) }) // both fingers held still past a long press
    vi.useRealTimers()
    // The menu loads lazily: give it the time it would take to show.
    const t0 = performance.now()
    await waitFor(() => performance.now() - t0 > 300, 'time for a menu to load')
    expect(menuItem('Add task here')).toBeUndefined()
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 2, pointerType: 'touch' }))
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'touch', isPrimary: true }))
    await r.unmount()
  })
  it('while two fingers are down the grid holds the page still; one finger still scrolls it (Z5)', async () => {
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    const el = scroller()
    const p = (type: string, id: number, y: number) => act(() => { el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: 100, clientY: y, bubbles: true })) })
    const touchmove = () => { const e = new TouchEvent('touchmove', { bubbles: true, cancelable: true }); el.dispatchEvent(e); return e }
    p('pointerdown', 1, 200)
    expect(touchmove().defaultPrevented).toBe(false)
    p('pointerdown', 2, 300)
    // A pinch that also pans must not become a native scroll, which would cancel its pointers.
    expect(touchmove().defaultPrevented).toBe(true)
    p('pointerup', 2, 300)
    expect(touchmove().defaultPrevented).toBe(false)
    p('pointerup', 1, 200)
    await r.unmount()
  })
  it('a drag at 1.6 px a minute drops at old + px / 1.6, snapped to the quarter hour (Review Focus 1)', async () => {
    const id = await createTask({ title: 'Write the report', due: { date: DATE, time: '10:00' }, estimate_minutes: 60 })
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => r.container.querySelector(`[data-block="${id}"]`) !== null, 'the block')
    // Ctrl + wheel by exactly two (1.1 ** 7.27…): the hours double, 0.8 → 1.6 px a minute.
    wheel(scroller(), -100 * Math.log(2) / Math.log(1.1), { ctrlKey: true })
    await waitFor(() => Math.abs(parseFloat(hourTop()) - 96) < 1e-6, 'zoomed to 1.6')
    const scale = parseFloat(hourTop()) / 60
    const y = (minutes: number) => minutes * scale
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON() {} }) as DOMRect
      if (this.hasAttribute('data-block')) return box(y(10 * 60), y(60))
      return box(0, y(24 * 60))
    })
    document.elementFromPoint = () => document.querySelector<HTMLElement>(`[data-drop-day="${DATE}"]`)
    const mouse = (target: EventTarget, type: string, clientY: number) =>
      act(async () => { target.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 50, clientY })) })
    const grab = y(10 * 60 + 30), px = 290 // 290 / 1.6 = 181.25 min → 180 (13:00); a fixed 0.8 reads the whole column offset at the wrong scale (23:45)
    await mouse(r.container.querySelector(`[data-block="${id}"]`)!, 'pointerdown', grab)
    await mouse(window, 'pointermove', grab + px / 2)
    await mouse(window, 'pointermove', grab + px)
    await mouse(window, 'pointerup', grab + px)
    await waitFor(async () => (await getTask(id))?.due?.time !== '10:00', 'dropped')
    expect((await getTask(id))?.due).toEqual({ date: DATE, time: '13:00' })
    await r.unmount()
  })
  it('Ctrl + wheel during a mouse drag does not zoom, and the drop lands where the pointer is', async () => {
    const id = await createTask({ title: 'Write the report', due: { date: DATE, time: '10:00' }, estimate_minutes: 60 })
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => r.container.querySelector(`[data-block="${id}"]`) !== null, 'the block')
    const y = (minutes: number) => minutes * DEFAULT_SCALE
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON() {} }) as DOMRect
      if (this.hasAttribute('data-block')) return box(y(10 * 60), y(60))
      return box(0, y(24 * 60))
    })
    document.elementFromPoint = () => document.querySelector<HTMLElement>(`[data-drop-day="${DATE}"]`)
    const mouse = (target: EventTarget, type: string, clientY: number) =>
      act(async () => { target.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: 50, clientY })) })
    const grab = y(10 * 60 + 30), px = y(3 * 60) // three hours down: 13:00
    await mouse(r.container.querySelector(`[data-block="${id}"]`)!, 'pointerdown', grab)
    await mouse(window, 'pointermove', grab + px / 2)
    const e = wheel(scroller(), -100 * Math.log(2) / Math.log(1.1), { ctrlKey: true })
    expect(e.defaultPrevented).toBe(true) // still no page zoom
    await act(async () => {})
    expect(hourTop()).toBe('48px')
    await mouse(window, 'pointermove', grab + px)
    await mouse(window, 'pointerup', grab + px)
    await waitFor(async () => (await getTask(id))?.due?.time !== '10:00', 'dropped')
    expect((await getTask(id))?.due).toEqual({ date: DATE, time: '13:00' })
    await r.unmount()
  })
  it('the menu makes time slots larger, smaller and back to default; limits disable their item (Z7)', async () => {
    const r = await render(<CalendarView mode="week" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    const item = async (sel: string) => {
      if (!document.querySelector(sel)) await click(r.container.querySelector('[aria-label="More actions"]')!)
      await waitFor(() => !!document.querySelector(sel), sel)
      return document.querySelector<HTMLElement>(sel)!
    }
    expect(document.querySelector('[data-scale-reset]')).toBeNull()
    await click(await item('[data-scale-in]'))
    await waitFor(() => hourTop() === '60px', 'x1.25')
    await click(await item('[data-scale-reset]'))
    await waitFor(() => hourTop() === '48px', 'default again')
    for (let i = 0; i < 4; i++) await click(await item('[data-scale-out]'))
    await waitFor(() => hourTop() === `${0.4 * 60}px`, 'at the smallest')
    expect((await item('[data-scale-out]')).hasAttribute('disabled')).toBe(true)
    await r.unmount()
  })
  it('larger then smaller hides "Default size" despite float drift', async () => {
    const r = await render(<CalendarView mode="week" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    const item = async (sel: string) => {
      if (!document.querySelector(sel)) await click(r.container.querySelector('[aria-label="More actions"]')!)
      await waitFor(() => !!document.querySelector(sel), sel)
      return document.querySelector<HTMLElement>(sel)!
    }
    await click(await item('[data-scale-in]'))
    await waitFor(() => !!document.querySelector('[data-scale-reset]'), 'reset shown')
    await click(await item('[data-scale-out]'))
    await waitFor(() => hourTop() === '48px', 'back to 48')
    await waitFor(() => !document.querySelector('[data-scale-reset]'), 'reset hidden')
    await r.unmount()
  })
})

/** The height of an hour as the grid draws it: where the 1 o'clock label sits. */
const hourPx = (root: ParentNode) => parseFloat(root.querySelectorAll<HTMLElement>('[data-hour-label]')[1].style.top)
/** A wheel event with its modifier keys (happy-dom's WheelEvent leaves them out). */
function wheelEvent(deltaY: number, keys: { ctrlKey?: boolean; metaKey?: boolean } = {}): WheelEvent {
  const e = new WheelEvent('wheel', { deltaY, cancelable: true, bubbles: true })
  Object.defineProperties(e, { ctrlKey: { value: !!keys.ctrlKey }, metaKey: { value: !!keys.metaKey } })
  return e
}
const stored = async () => ((await getMeta<{ hourHeight?: number } | null>(GRID_PREFS_META_KEY, null)) ?? {}).hourHeight

describe('zooming the time grid', () => {
  it('Ctrl + scroll over the grid makes hours taller, and the height is kept on this device', async () => {
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => r.container.querySelectorAll('[data-hour-label]').length > 1, 'the grid')
    expect(hourPx(r.container)).toBe(48)
    const scroller = r.container.querySelector<HTMLElement>('[data-calendar-scroller]')!
    // A plain scroll scrolls.
    const plain = wheelEvent(-100)
    await act(async () => { scroller.dispatchEvent(plain) })
    expect(plain.defaultPrevented).toBe(false)
    expect(hourPx(r.container)).toBe(48)
    const zoom = wheelEvent(-100, { ctrlKey: true })
    await act(async () => { scroller.dispatchEvent(zoom) })
    expect(zoom.defaultPrevented).toBe(true)
    expect(hourPx(r.container)).toBeGreaterThan(48)
    await waitFor(async () => ((await stored()) ?? 0) > 48, 'the height saved')
    await r.unmount()
  })

  it('keeps the zoom within bounds, and reads a stored height', async () => {
    await setMeta(GRID_PREFS_META_KEY, { hourHeight: 180 })
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => r.container.querySelectorAll('[data-hour-label]').length > 1 && hourPx(r.container) === 180, 'the stored height')
    const scroller = r.container.querySelector<HTMLElement>('[data-calendar-scroller]')!
    for (let i = 0; i < 4; i++) await act(async () => { scroller.dispatchEvent(wheelEvent(-100, { metaKey: true })) })
    expect(hourPx(r.container)).toBe(MAX_HOUR_PX)
    await r.unmount()
  })

  it('zoomed in, a short block is drawn its own length, not the 25 minutes of the least zoom', async () => {
    await setMeta(GRID_PREFS_META_KEY, { hourHeight: 144 })
    const id = await createTask({ title: 'Pick up the bag', due: { date: DATE, time: '12:30' }, estimate_minutes: 15 })
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => hourPx(r.container) === 144 && r.container.querySelector(`[data-block="${id}"]`) !== null, 'the block')
    // 2.4 px a minute: 15 minutes are 36 px, where the old 25-minute floor drew 60.
    expect(r.container.querySelector<HTMLElement>(`[data-block="${id}"]`)!.style.height).toBe('36px')
    await r.unmount()
  })

  it('Zoom in and Zoom out in the ⋯ menu, without a gesture', async () => {
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => !!r.container.querySelector('[data-page-header] button[aria-label="More actions"]') && r.container.querySelectorAll('[data-hour-label]').length > 1, 'the page header')
    await click(r.container.querySelector('[data-page-header] button[aria-label="More actions"]')!)
    await waitFor(() => !!document.querySelector('[data-grid-zoom="in"]'), 'the menu')
    await click(document.querySelector<HTMLElement>('[data-grid-zoom="in"]')!)
    expect(hourPx(r.container)).toBe(60)
    // The menu stays open to press again.
    await click(document.querySelector<HTMLElement>('[data-grid-zoom="out"]')!)
    expect(hourPx(r.container)).toBe(48)
    await r.unmount()
  })
})
