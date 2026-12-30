import { describe, expect, it } from 'vitest'
import { drawnDays, offsetOf, settledIndex } from './scrollDays'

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
