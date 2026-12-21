import { describe, expect, it } from 'vitest'
import { gridWidth } from './calendarMode'

describe('Days on a phone (fork: calendar-n-days)', () => {
  it("keeps a minimum column width, seven like Week's", () => {
    expect(gridWidth('days', 7)).toBe('max(100%, 56rem)')
    expect(gridWidth('week', 7)).toBe('max(100%, 56rem)')
    expect(gridWidth('days', 5)).toBe('max(100%, 25.5rem)')
    expect(gridWidth('day', 1)).toBeUndefined()
  })
})
