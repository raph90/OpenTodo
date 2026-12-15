import { describe, expect, it, vi } from 'vitest'
import type { MouseEvent } from 'react'
import { notePointerDown, tapTask } from './tapTask'

describe('tapTask', () => {
  it.each([
    { pointerType: 'touch' },
    { sourceCapabilities: { firesTouchEvents: true } },
    { pointerType: 'mouse' }, // WebKit can label the click as a mouse even after touch.
    {}, // Safari sends a plain click after a touch pointer down.
  ])('opens on the first tap with %j', (nativeEvent) => {
    const select = vi.fn(); const open = vi.fn()
    notePointerDown('touch')
    tapTask({ nativeEvent, detail: 1 } as unknown as MouseEvent, 'a', select, open)
    expect(open).toHaveBeenCalledWith('a')
    expect(select).not.toHaveBeenCalled()
  })

  it.each([
    ['mouse', 1],
    ['pen', 1],
    ['', 0], // Keyboard activation after a touch.
  ] as const)('keeps selection for pointer "%s" with click count %i', (pointerType, detail) => {
    const select = vi.fn(); const open = vi.fn()
    notePointerDown(pointerType || 'touch')
    tapTask({ nativeEvent: { pointerType }, detail } as unknown as MouseEvent, 'b', select, open)
    expect(select).toHaveBeenCalledWith('b')
    expect(open).not.toHaveBeenCalled()
  })
})
