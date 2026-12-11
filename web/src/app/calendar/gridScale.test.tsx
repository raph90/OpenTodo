// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { resetDeviceId } from '../../lib/ops'
import { render, type, waitFor } from '../../ui/test-utils'
import { CalendarView } from '../CalendarView'
import { resetPanel } from '../panel'
import { resetTaskPage } from '../taskPage.testkit'
import { HourGutter } from './DayColumn'
import { GridScaleContext } from './gridScale'

describe('the grid draws at the live scale (fork: calendar-zoom)', () => {
  it('outside a provider the gutter is upstream 48 px an hour', async () => {
    const r = await render(<HourGutter />)
    const labels = r.container.querySelectorAll<HTMLElement>('[data-hour-label]')
    expect(labels[1].style.top).toBe('48px')
    expect(r.container.querySelector<HTMLElement>('[data-hour-gutter]')!.style.height).toBe(`${24 * 48}px`)
    await r.unmount()
  })
  it('at 1.6 px a minute an hour is 96 px', async () => {
    const r = await render(<GridScaleContext value={1.6}><HourGutter /></GridScaleContext>)
    expect(r.container.querySelectorAll<HTMLElement>('[data-hour-label]')[1].style.top).toBe('96px')
    expect(r.container.querySelector<HTMLElement>('[data-hour-gutter]')!.style.height).toBe(`${24 * 96}px`)
    await r.unmount()
  })
})

describe('the add gestures follow the live scale', () => {
  beforeEach(async () => {
    resetTaskPage()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 18, 12, 0))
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
    resetPanel()
  })

  it('at 1.6 px a minute a double-click at 192 px adds at 02:00', async () => {
    const r = await render(<GridScaleContext value={1.6}><CalendarView mode="week" /></GridScaleContext>)
    const col = () => r.container.querySelector<HTMLElement>('[data-drop-day="2026-11-17"]')
    await waitFor(() => !!col(), 'the grid')
    expect(col()!.style.height).toBe(`${24 * 96}px`)
    await act(async () => { col()!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: 10, clientY: 192 + 1 })) })
    await waitFor(() => document.querySelector('[role="dialog"] textarea') !== null, 'the add dialog')
    const input = document.querySelector<HTMLTextAreaElement>('[role="dialog"] textarea')!
    await type(input, 'Early call')
    await act(async () => { input.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(async () => (await db.tasks.toArray()).some((t) => t.title === 'Early call'), 'the new task')
    const task = (await db.tasks.toArray()).find((t) => t.title === 'Early call')!
    expect(task.due).toEqual({ date: '2026-11-17', time: '02:00' })
    await r.unmount()
  })
})
