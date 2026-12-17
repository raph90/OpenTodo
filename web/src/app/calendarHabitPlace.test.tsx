// @vitest-environment happy-dom
// An untimed habit in the calendar (OpenSpec change today-habit-deck, task 3.2): placed today,
// its block moves again for today only; the habit itself stays untimed.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { movedTimes } from '../lib/habitInstances'
import { placeHabit } from '../lib/habitInstanceActions'
import { getTask } from '../lib/localData'
import { createSlot } from '../lib/slots'
import { createTask, resetDeviceId, updateTask } from '../lib/ops'
import { render, waitFor } from '../ui/test-utils'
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

function layout(start: number, length: number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON() {} }) as DOMRect
    if (this.hasAttribute('data-block')) return box(y(start), y(length))
    return box(0, y(24 * 60))
  })
  document.elementFromPoint = () => document.querySelector<HTMLElement>(`[data-drop-day="${DAY}"]`)!
}

async function drag(el: Element, fromY: number, toY: number) {
  const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 50 }
  await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientY: fromY })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: fromY + 6 })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: toY })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: toY })) })
}

describe('an untimed habit in the calendar', () => {
  it.each([DAY, '2026-10-13', '2026-10-10'])('moves a placed block due %s into a slot without changing the habit or adding an exception', async due => {
    const id = await createTask({ title: 'Journal', due: { date: due }, recurrence: 'every day' })
    await updateTask(id, { habit: true })
    await placeHabit(id, '10:00', { today: DAY })
    const slot = await createSlot({ title: 'Afternoon', date: DAY, start: '12:30', minutes: 90 })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => r.container.querySelector(`[data-block="${id}"]`) !== null, 'the placed block')
    layout(10 * 60, 30)
    await drag(r.container.querySelector(`[data-block="${id}"]`)!, y(10 * 60 + 10), y(11 * 60 + 10))
    await waitFor(async () => movedTimes(await db.habitInstances.toArray(), DAY)(id, '') === '11:00', 'moved on the grid')
    vi.restoreAllMocks()
    layout(11 * 60, 30)
    document.elementFromPoint = () => r.container.querySelector(`[data-drop-slot="${slot.id}"]`)
    await drag(r.container.querySelector(`[data-block="${id}"]`)!, y(11 * 60 + 10), y(13 * 60 + 10))
    await waitFor(async () => movedTimes(await db.habitInstances.toArray(), DAY)(id, '') === '13:00', 'moved for today')
    expect((await getTask(id))?.due).toEqual({ date: due })
    await waitFor(() => !!r.container.querySelector(`[data-slot-habit="${id}"]`), 'the placement inside the slot')
    expect(r.container.querySelector(`[data-block="${id}"], [data-projected^="proj:${id}:${DAY}"]`)).toBeNull()
    expect((await db.tasks.toArray()).filter(task => task.series_id === id)).toHaveLength(0)
    await r.unmount()
  })
})
