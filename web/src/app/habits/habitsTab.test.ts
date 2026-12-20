import { describe, expect, it } from 'vitest'
import { habitsTabOf } from './habitsTab'

describe('habitsTabOf', () => {
  it('a bare /habits shows the tab chosen last, except on a phone', () => {
    expect(habitsTabOf({}, 'activities')).toBe('activities')
    expect(habitsTabOf({}, 'activities', true)).toBe('habits')
  })
  it('a route\'s own tab and a habit\'s page win over what was chosen', () => {
    expect(habitsTabOf({ tab: 'activities' }, 'habits', true)).toBe('activities')
    expect(habitsTabOf({ id: 'h1' }, 'activities')).toBe('habits')
  })
})
