// @vitest-environment happy-dom
import { act, useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '../../ui/test-utils'
import { drawnDays, nearestCopy, offsetOf, settledIndex, settleOn, useCalendarPeriod, useScrollDays } from './scrollDays'

describe('calendar-scroll-days arithmetic', () => {
  it('draws as many days again before and after the period', () => {
    expect(drawnDays(['2026-10-14', '2026-10-15'])).toEqual(['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17'])
    expect(drawnDays([])).toEqual([])
  })
  it('settles on the nearest whole column, either direction, within the drawn days', () => {
    expect(settledIndex(700, 100, 21)).toBe(7)
    expect(settledIndex(940, 100, 21)).toBe(9)
    expect(settledIndex(-940, 100, 21)).toBe(9)
    expect(settledIndex(5000, 100, 21)).toBe(20)
    expect(settledIndex(300, 0, 21)).toBe(0)
  })
  it('puts a column at the start edge, negative in a right-to-left page', () => {
    expect(offsetOf(7, 100, false)).toBe(700)
    expect(offsetOf(7, 100, true)).toBe(-700)
  })
})

// PR 194 review: held settles, a reactive scrolled week, the agenda, the visit's scope, the nearest copy.
describe('useScrollDays and useCalendarPeriod', () => {
  const drawn = drawnDays(['2026-10-14', '2026-10-15', '2026-10-16'])
  const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!
  afterEach(() => { Object.defineProperty(HTMLElement.prototype, 'offsetWidth', width); document.body.removeAttribute('data-span-dragging') })

  function Grid({ busy, onSettle }: { busy: boolean; onSettle: (d: string) => void }) {
    const ref = useRef<HTMLDivElement>(null)
    useScrollDays(ref, drawn, 3, true, busy, onSettle)
    return <div ref={ref} data-scroller><div data-calendar-grid>{drawn.map((d) => <div key={d} data-drop-day={d} />)}</div></div>
  }
  async function scrolled(r: { container: HTMLElement }, left: number) {
    const el = r.container.querySelector<HTMLElement>('[data-scroller]')!
    let at = 0
    Object.defineProperty(el, 'scrollLeft', { configurable: true, get: () => at, set: (v: number) => { at = v } })
    at = left
    await act(async () => { el.dispatchEvent(new Event('scroll')); el.dispatchEvent(new Event('scrollend')) })
  }

  it('a scroll that settles during a placement is taken when it ends', async () => {
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get(this: HTMLElement) { return this.hasAttribute('data-drop-day') ? 100 : 0 } })
    const onSettle = vi.fn()
    const r = await render(<Grid busy onSettle={onSettle} />)
    await scrolled(r, 500)
    expect(onSettle).not.toHaveBeenCalled()
    await r.rerender(<Grid busy={false} onSettle={onSettle} />)
    expect(onSettle).toHaveBeenCalledWith('2026-10-16')
    await r.unmount()
  })

  it('a span drag holds the settle until the pointer lets go', async () => {
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get(this: HTMLElement) { return this.hasAttribute('data-drop-day') ? 100 : 0 } })
    const onSettle = vi.fn()
    const r = await render(<Grid busy={false} onSettle={onSettle} />)
    document.body.setAttribute('data-span-dragging', '')
    await scrolled(r, 400)
    expect(onSettle).not.toHaveBeenCalled()
    document.body.removeAttribute('data-span-dragging')
    await act(async () => { window.dispatchEvent(new Event('pointerup')) })
    await waitFor(() => onSettle.mock.calls.length > 0, 'the held settle')
    expect(onSettle).toHaveBeenCalledWith('2026-10-15')
    await r.unmount()
  })

  function Period({ agenda = false, mode = 'week' }: { agenda?: boolean; mode?: string }) {
    const { period } = useCalendarPeriod(mode, 7, '2026-10-14', 1, agenda)
    return <p data-period>{period[0]}</p>
  }
  const first = (r: { container: HTMLElement }) => r.container.querySelector('[data-period]')!.textContent

  it('a scrolled week shows without a new date, the agenda keeps its weekday, and leaving the view drops it', async () => {
    const r = await render(<Period />)
    expect(first(r)).toBe('2026-10-12')
    await act(async () => { settleOn('2026-10-14', true) })
    expect(first(r)).toBe('2026-10-14')
    const a = await render(<Period agenda />)
    expect(first(a)).toBe('2026-10-12')
    await a.unmount()
    await r.rerender(<Period mode="days" />)
    await r.rerender(<Period />)
    expect(first(r)).toBe('2026-10-12')
    await r.unmount()
  })

  it('the selection scrolls to the copy nearest the view', async () => {
    const r = await render(<div data-scroller><b data-cal-id="x" data-n="1" /><b data-cal-id="x" data-n="2" /></div>)
    const scroller = r.container.querySelector<HTMLElement>('[data-scroller]')!
    const box = (left: number, w: number) => ({ left, right: left + w, top: 0, bottom: 10, width: w, height: 10, x: left, y: 0, toJSON() {} }) as DOMRect
    scroller.getBoundingClientRect = () => box(0, 300)
    const [one, two] = r.container.querySelectorAll<HTMLElement>('[data-cal-id]')
    one.getBoundingClientRect = () => box(-300, 100)
    two.getBoundingClientRect = () => box(50, 100)
    expect(nearestCopy('x', scroller)).toBe(two)
    await r.unmount()
  })
})
