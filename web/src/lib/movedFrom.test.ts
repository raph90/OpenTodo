import { describe, expect, it } from 'vitest'
import { viewedTask } from './dates'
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

  it('reads the stored date of a record shown in another time zone (PR 223 review)', () => {
    const own = { series_id: 's', occurrence_date: '2027-01-02', due: { date: '2027-01-02', time: '00:30', tz: 'Asia/Tokyo' } }
    const moved = { ...own, due: { ...own.due, date: '2027-01-03' } }
    expect(viewedTask(own, 'UTC').due?.date).toBe('2027-01-01')
    expect(movedFrom(viewedTask(own, 'UTC'))).toBeNull()
    expect(viewedTask(moved, 'UTC').due?.date).toBe('2027-01-02')
    expect(movedFrom(viewedTask(moved, 'UTC'))).toBe('2027-01-02')
  })

  it('the stored dates viewedTask remembers are reset between tests (PR 223 review)', async () => {
    const { resettableNames } = await import('./moduleState')
    expect(resettableNames()).toContain('storedDue')
  })
})
