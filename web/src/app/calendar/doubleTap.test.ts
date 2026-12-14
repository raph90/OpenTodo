import { describe, expect, it, vi } from 'vitest'
import type { MouseEvent } from 'react'
import { DOUBLE_TAP_MS, notePointerDown, tapTask } from './doubleTap'

// GitHub issue #2098: on a touch screen a second tap on the same calendar task opens it.
const touch = { nativeEvent: { pointerType: 'touch' } } as unknown as MouseEvent
const mouse = { nativeEvent: { pointerType: 'mouse' } } as unknown as MouseEvent

describe('tapTask', () => {
  it('a second tap on the same task opens it; the first selects', () => {
    const select = vi.fn(); const open = vi.fn()
    tapTask(touch, 'a', select, open, 1000)
    tapTask(touch, 'a', select, open, 1000 + DOUBLE_TAP_MS - 1)
    expect(select).toHaveBeenCalledTimes(1)
    expect(open).toHaveBeenCalledWith('a')
  })
  it('a slow second tap, or a tap on another task, selects again', () => {
    const select = vi.fn(); const open = vi.fn()
    tapTask(touch, 'b', select, open, 5000)
    tapTask(touch, 'b', select, open, 5000 + DOUBLE_TAP_MS + 1)
    tapTask(touch, 'c', select, open, 5000 + DOUBLE_TAP_MS + 2)
    expect(open).not.toHaveBeenCalled()
    expect(select).toHaveBeenCalledTimes(3)
  })
  it("Safari's tap: a click without a pointer type after a touch's pointer down counts as a tap (calendar-open-fixes)", () => {
    const select = vi.fn(); const open = vi.fn()
    const plain = { nativeEvent: {} } as unknown as MouseEvent
    notePointerDown('touch')
    tapTask(plain, 'e', select, open, 20000)
    tapTask(plain, 'e', select, open, 20100)
    expect(open).toHaveBeenCalledWith('e')
    notePointerDown('mouse')
    tapTask(plain, 'f', select, open, 30000)
    tapTask(plain, 'f', select, open, 30100)
    expect(open).toHaveBeenCalledTimes(1)
  })
  it('a keyboard click after a touch is no tap: it is not counted toward a double tap', () => {
    const select = vi.fn(); const open = vi.fn()
    const keyboard = { nativeEvent: {}, detail: 0 } as unknown as MouseEvent
    notePointerDown('touch')
    tapTask(keyboard, 'g', select, open, 40000)
    tapTask(keyboard, 'g', select, open, 40100)
    expect(open).not.toHaveBeenCalled()
    expect(select).toHaveBeenCalledTimes(2)
  })
  it('a mouse click only selects (the double-click opens)', () => {
    const select = vi.fn(); const open = vi.fn()
    tapTask(mouse, 'd', select, open, 9000)
    tapTask(mouse, 'd', select, open, 9001)
    expect(open).not.toHaveBeenCalled()
    expect(select).toHaveBeenCalledTimes(2)
  })
})
