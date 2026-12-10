// @vitest-environment happy-dom
// The phone tab bar's choice of destinations (fork: tab-bar-choice): three tabs, per device.
import { afterEach, describe, expect, it } from 'vitest'
import { parseTabChoice, readTabChoice, resolveTabs, setTabChoice, TAB_BAR_KEY } from './tabBar'

const DEFAULT = ['inbox', 'today', 'upcoming'] as const
const all = () => true

afterEach(() => localStorage.clear())

describe('the tab bar choice', () => {
  it('with nothing saved the bar keeps its default destinations', () => {
    expect(readTabChoice()).toBeNull()
    expect(resolveTabs(readTabChoice(), DEFAULT, all)).toEqual(['inbox', 'today', 'upcoming'])
  })

  it('a saved choice is the bar, in its order', () => {
    setTabChoice(['calendar', 'today', 'views'])
    expect(localStorage.getItem(TAB_BAR_KEY)).toBe('calendar,today,views')
    expect(resolveTabs(readTabChoice(), DEFAULT, all)).toEqual(['calendar', 'today', 'views'])
    setTabChoice(null)
    expect(localStorage.getItem(TAB_BAR_KEY)).toBeNull()
  })

  it('an unknown, repeated or incomplete choice reads as none', () => {
    expect(parseTabChoice('calendar,nope,today')).toBeNull()
    expect(parseTabChoice('calendar,calendar,today')).toBeNull()
    expect(parseTabChoice('calendar,today')).toBeNull()
    expect(parseTabChoice('trash,today,inbox')).toBeNull()
    expect(parseTabChoice(null)).toBeNull()
    expect(parseTabChoice('focus,habits,anytime')).toEqual(['focus', 'habits', 'anytime'])
  })

  it('a destination that is off gives its place to the first default one the bar lacks', () => {
    expect(resolveTabs(['calendar', 'habits', 'today'], DEFAULT, (id) => id !== 'habits')).toEqual(['calendar', 'inbox', 'today'])
    expect(resolveTabs(['inbox', 'habits', 'today'], DEFAULT, (id) => id !== 'habits')).toEqual(['inbox', 'upcoming', 'today'])
  })
})
