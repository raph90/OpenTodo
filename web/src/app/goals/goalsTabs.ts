import { createStoredValue } from '../../lib/deviceStorage'
import { t } from '../../lib/i18n'
import { navigate, type Route } from '../router'

type GoalsTab = 'stats' | 'goals' | 'measures'

export const goalsTabs = () => [
  { id: 'stats', label: t('Stats') },
  { id: 'goals', label: t('Goals') },
  { id: 'measures', label: t('Measures') },
] as const

const storedTab = createStoredValue<GoalsTab>('ot.goals.tab', {
  parse: (raw) => raw === 'measures' || raw === 'goals' ? raw : 'stats',
  serialize: (v) => v,
})

export function useGoalsTab(routeTab?: GoalsTab): GoalsTab {
  const stored = storedTab.use()
  return routeTab ?? stored
}

export function selectGoalsTab(next: GoalsTab, go: (route: Route) => void = navigate) {
  // The space and the Goals tab share /goals, so save the choice even if the URL stays put.
  storedTab.set(next)
  go(next === 'goals' ? { view: 'goals' } : { view: 'goals', tab: next })
}
