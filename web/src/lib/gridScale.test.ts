import { describe, expect, it } from 'vitest'
import { anchoredScrollTop, clampScale, DEFAULT_SCALE, MAX_SCALE, MIN_SCALE, minuteAtPointer, pinchScale, stepScale, wheelScale } from './gridScale'

describe('grid scale (fork: calendar-zoom Z1, Z4–Z7)', () => {
  it('defaults to upstream 48 px an hour and clamps to 0.4–2.4', () => {
    expect(DEFAULT_SCALE).toBe(0.8)
    expect(clampScale(0.1)).toBe(MIN_SCALE)
    expect(clampScale(9)).toBe(MAX_SCALE)
    expect(clampScale(1.2)).toBe(1.2)
  })
  it('a wheel notch up (negative deltaY) zooms in by 10 %, down zooms out', () => {
    expect(wheelScale(1, -100)).toBeCloseTo(1.1)
    expect(wheelScale(1, 100)).toBeCloseTo(1 / 1.1)
  })
  it('a trackpad pinch (small deltaY) moves a little, never a jump', () => {
    const s = wheelScale(1, -3)
    expect(s).toBeGreaterThan(1)
    expect(s).toBeLessThan(1.01)
  })
  it('wheel and pinch stay inside the limits', () => {
    expect(wheelScale(MAX_SCALE, -1000)).toBe(MAX_SCALE)
    expect(pinchScale(0.8, 100, 10)).toBe(MIN_SCALE)
  })
  it('a pinch scales by the ratio of finger distances', () => {
    expect(pinchScale(0.8, 100, 200)).toBeCloseTo(1.6)
  })
  it('menu steps are x1.25 and /1.25', () => {
    expect(stepScale(0.8, 'in')).toBeCloseTo(1)
    expect(stepScale(1, 'out')).toBeCloseTo(0.8)
    expect(stepScale(MAX_SCALE, 'in')).toBe(MAX_SCALE)
  })
  it('the minute under the pointer stays under the pointer (Z6)', () => {
    // grid top on screen at 100 px, pointer at 340 px, 0.8 px/min: minute 300 (05:00)
    const minute = minuteAtPointer(340, 100, 0.8)
    expect(minute).toBe(300)
    // scrolled 50 px, zoom 0.8 -> 1.6: the minute moves 240 px down the content, so scroll 240 more
    expect(anchoredScrollTop(50, minute, 0.8, 1.6)).toBe(290)
    expect(anchoredScrollTop(0, 0, 0.8, 1.6)).toBe(0)
  })
})
