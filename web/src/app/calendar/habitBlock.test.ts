// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type React from 'react'
import { noteHold, stillHold } from './habitBlock'

// calendar-open-fixes: a finger's still long press on a habit block opens its menu; a tap, a drag or a mouse does not.
const ev = (pointerType: string, timeStamp: number, x = 10, y = 10, pointerId = 1, isPrimary = true) => ({ pointerType, timeStamp, clientX: x, clientY: y, pointerId, isPrimary }) as unknown as React.PointerEvent

describe('stillHold', () => {
  it('a finger held still for half a second is a hold', () => {
    noteHold(ev('touch', 1000))
    expect(stillHold(ev('touch', 1500))).toBe(true)
  })
  it('a quick tap, a moved finger or a mouse is not', () => {
    noteHold(ev('touch', 1000))
    expect(stillHold(ev('touch', 1100))).toBe(false)
    noteHold(ev('touch', 1000))
    expect(stillHold(ev('touch', 1600, 60, 10))).toBe(false)
    noteHold(ev('mouse', 1000))
    expect(stillHold(ev('mouse', 1600))).toBe(false)
  })
  it.each(['mouse', 'pen'])('a %s press elsewhere does not cancel a finger hold', (pointerType) => {
    noteHold(ev('touch', 1000))
    window.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2, pointerType }))
    expect(stillHold(ev('touch', 1500))).toBe(true)
  })
  it.each(['mouse', 'pen'])('a %s on another habit cannot consume a finger hold', (pointerType) => {
    noteHold(ev('touch', 1000))
    noteHold(ev(pointerType, 1100, 50, 50, 2))
    expect(stillHold(ev(pointerType, 1600, 50, 50, 2))).toBe(false)
    expect(stillHold(ev('touch', 1700))).toBe(true)
  })
  it('a second finger is a pinch: neither its own hold nor the first finger\'s counts', () => {
    noteHold(ev('touch', 1000, 10, 10, 2, false))
    expect(stillHold(ev('touch', 1600, 10, 10, 2, false))).toBe(false)
    noteHold(ev('touch', 1000))
    window.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2, pointerType: 'touch' }))
    expect(stillHold(ev('touch', 1600))).toBe(false)
  })
})
