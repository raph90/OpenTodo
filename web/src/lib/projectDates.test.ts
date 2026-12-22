import { describe, expect, it } from 'vitest'
import { datesProblem, inside, type ProjectDates } from './projectDates'

const d = (start = '', deadline = ''): ProjectDates => ({ start, deadline })

describe('project dates (project-dates)', () => {
  const q1 = d('2027-01-01', '2027-03-31')

  it('inside: an undated project fits; an undated parent or side sets no bound', () => {
    expect(inside(d(), q1)).toBe(true)
    expect(inside(d('2027-01-10', '2027-02-28'), q1)).toBe(true)
    expect(inside(q1, q1)).toBe(true)
    expect(inside(d('2026-12-31', '2027-02-01'), q1)).toBe(false)
    expect(inside(d('', '2027-04-01'), q1)).toBe(false)
    expect(inside(d('2027-04-01'), q1)).toBe(false)
    expect(inside(d('2020-01-01', '2030-01-01'), d())).toBe(true)
    expect(inside(d('2027-02-01', '2029-01-01'), d('2027-01-01'))).toBe(true)
    expect(inside(d('', '2026-12-01'), d('2027-01-01'))).toBe(false)
    expect(inside(d('2026-01-01'), d('', '2027-01-01'))).toBe(true)
  })

  it('datesProblem: start after deadline, outside the parent, leaving out a sub-project; none for allowed dates', () => {
    expect(datesProblem(d('2027-02-01', '2027-01-01'), null, [])).toContain('on or before')
    expect(datesProblem(d('2026-12-31'), q1, [])).toContain('parent')
    expect(datesProblem(d('2027-01-01', '2027-02-01'), null, [{ name: 'Site', dates: d('2027-01-10', '2027-02-28') }])).toContain('Site')
    expect(datesProblem(d(), null, [{ name: 'Site', dates: d('2027-01-10', '2027-02-28') }])).toBeNull()
    expect(datesProblem(d('2027-01-10', '2027-02-28'), q1, [{ name: 'Open', dates: d() }])).toBeNull()
  })
})
