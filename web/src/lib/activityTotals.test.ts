import { describe, expect, it } from 'vitest'
import { activityTotals } from './activityTotals'

describe('activityTotals (activities-table)', () => {
  // Wednesday 16 December 2026.
  const today = '2026-12-16'
  const logs = new Map([
    ['2026-12-17', 100], // tomorrow: never counted
    ['2026-12-16', 1],
    ['2026-12-13', 2], // Sunday
    ['2026-12-12', 4], // Saturday
    ['2026-12-01', 8],
    ['2026-11-30', 16],
    ['2026-10-25', 32], // Sunday, the first day of the oldest week with a Sunday start
    ['2026-10-24', 64], // a day before it: outside the trend
  ])

  it('a Sunday week start: this week from Sunday 13, eight Sunday weeks back to October 25', () => {
    const c = activityTotals(logs, today, '2026-12-13')
    expect([c.d, c.w, c.m]).toEqual([1, 3, 15])
    // Weeks from Oct 25, Nov 1, 8, 15, 22, 29, Dec 6, 13.
    expect(c.weeks).toEqual([32, 0, 0, 0, 0, 24, 4, 3])
  })

  it('a Saturday week start: this week from Saturday 12; October 25 falls in the oldest week, October 24 in it too', () => {
    const c = activityTotals(logs, today, '2026-12-12')
    expect([c.d, c.w, c.m]).toEqual([1, 7, 15])
    // Weeks from Oct 24, 31, Nov 7, 14, 21, 28, Dec 5, 12.
    expect(c.weeks).toEqual([96, 0, 0, 0, 0, 24, 0, 7])
  })

  it('a Monday week start: the day before the oldest week is left out', () => {
    const c = activityTotals(logs, today, '2026-12-14')
    expect(c.w).toBe(1)
    // Weeks from Oct 26 (so Oct 24 and 25 are out), Nov 2, 9, 16, 23, 30, Dec 7, 14.
    expect(c.weeks).toEqual([0, 0, 0, 0, 0, 24, 6, 1])
  })
})
