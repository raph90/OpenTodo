// @vitest-environment happy-dom
// The grid's swipe (fork: calendar-n-days): a grid wider than its scroller scrolls instead.
import { describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { render } from '../../ui/test-utils'
import { useSwipeDays } from './swipeDays'

function Grid({ step }: { step: (dir: 1 | -1) => void }) {
  return <div data-grid {...useSwipeDays(true, false, step)} />
}

function swipe(el: HTMLElement, dx: number) {
  el.dispatchEvent(Object.assign(new Event('touchstart', { bubbles: true }), { touches: [{ clientX: 200, clientY: 100 }] }))
  el.dispatchEvent(Object.assign(new Event('touchend', { bubbles: true }), { changedTouches: [{ clientX: 200 + dx, clientY: 100 }] }))
}

describe('swiping the grid', () => {
  it('moves the days when the grid fits, and not when it is wider than its scroller', async () => {
    const step = vi.fn()
    const r = await render(<Grid step={step} />)
    const el = r.container.querySelector<HTMLElement>('[data-grid]')!
    Object.defineProperty(el, 'clientWidth', { configurable: true, value: 320 })
    Object.defineProperty(el, 'scrollWidth', { configurable: true, value: 320 })
    await act(async () => swipe(el, -80))
    expect(step).toHaveBeenCalledWith(1)
    step.mockClear()
    Object.defineProperty(el, 'scrollWidth', { configurable: true, value: 336 })
    await act(async () => swipe(el, -80))
    expect(step).not.toHaveBeenCalled()
    await r.unmount()
  })
})
