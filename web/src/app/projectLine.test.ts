import { describe, expect, it } from 'vitest'
import { projectLine } from './projectLine'

describe('projectLine', () => {
  it('reads the dates, and flags dates outside the parent’s (project-dates)', () => {
    const base = { percent: 40, members: 2, viewer: false, maintenance: false }
    expect(projectLine({ ...base, dates: 'Jan 4 – Mar 31' })).toBe('40% done · 2 members · Jan 4 – Mar 31')
    expect(projectLine({ ...base, dates: 'Due May 1', clash: true })).toBe('40% done · 2 members · Due May 1 · Outside its parent’s dates')
    expect(projectLine(base)).toBe('40% done · 2 members')
  })
})
