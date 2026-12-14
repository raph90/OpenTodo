import { describe, expect, it } from 'vitest'
import type React from 'react'
import { noteHold, stillHold } from './habitBlock'

// calendar-open-fixes: a finger's still long press on a habit block opens its menu; a tap, a drag or a mouse does not.
const ev = (pointerType: string, timeStamp: number, x = 10, y = 10) => ({ pointerType, timeStamp, clientX: x, clientY: y, pointerId: 1 }) as unknown as React.PointerEvent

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
})
