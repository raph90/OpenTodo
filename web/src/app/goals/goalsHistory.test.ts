// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'

it('freezes the initial tab when loading /goals directly without history state', async () => {
  localStorage.setItem('ot.goals.tab', 'stats')
  history.replaceState(null, '', '/goals')
  const { currentRoute } = await import('../router')
  const { selectGoalsTab } = await import('./goalsTabs')
  expect(currentRoute()).toEqual({ view: 'goals', entryTab: 'stats' })
  selectGoalsTab('measures')
  expect(location.pathname).toBe('/goals/measures')
  history.back()
  await vi.waitFor(() => expect(currentRoute()).toEqual({ view: 'goals', entryTab: 'stats' }))
  expect(localStorage.getItem('ot.goals.tab')).toBe('measures')
})
