import { describe, expect, it } from 'vitest'
import { datesProblem, inside, type ProjectDates } from './projectDatesRule'
import rule from '../../../internal/projectdates/testdata/rule.vectors.json'

const d = (start = '', deadline = '', sector = ''): ProjectDates => ({ start, deadline, sector })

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

  // The shared cases (docs/contracts.md), which internal/projectdates/projectdates_test.go reads too.
  it.each(rule.cases)('datesProblem: $name', (c) => {
    const kids = c.children.map((k) => ({ name: k.name, dates: d(k.start, k.deadline, 'sector' in k ? k.sector : '') }))
    const got = datesProblem(d(c.own.start, c.own.deadline, 'sector' in c.own ? c.own.sector : ''), c.parent ? d(c.parent.start, c.parent.deadline, 'sector' in c.parent ? c.parent.sector : '') : null, kids)
    const kind = got === null ? '' : got.includes('on or before') ? 'order' : got.includes('parent') ? 'parent' : kids.some((k) => got.includes(k.name)) ? 'child' : '?'
    expect(kind).toBe(c.want)
  })
})
