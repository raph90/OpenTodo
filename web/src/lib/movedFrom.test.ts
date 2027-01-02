import { describe, expect, it } from 'vitest'
import { movedFrom } from './recurring'

describe('movedFrom (moved-occurrence-mark D1)', () => {
  it.each([
    ['a record moved to another day', { series_id: 's', occurrence_date: '2026-12-26', due: { date: '2027-01-02', time: '11:45' } }, '2026-12-26'],
    ['a record on its own date with a new time', { series_id: 's', occurrence_date: '2026-12-26', due: { date: '2026-12-26', time: '09:00' } }, null],
    ['a record without a due date', { series_id: 's', occurrence_date: '2026-12-26', due: null }, null],
    ['the series', { series_id: null, occurrence_date: null, due: { date: '2027-01-02' } }, null],
    ['an occurrence date without a series', { series_id: null, occurrence_date: '2026-12-26', due: { date: '2027-01-02' } }, null],
  ])('%s', (_, task, want) => {
    expect(movedFrom(task)).toBe(want)
  })
})
