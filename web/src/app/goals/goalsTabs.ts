import { rememberGoalsTab, usePreferredGoalsTab, type GoalsTab } from '../../lib/goalsTab'
import { t } from '../../lib/i18n'
import { navigate } from '../router'

export const goalsTabs = () => [
  { id: 'stats', label: t('Stats') },
  { id: 'goals', label: t('Goals') },
  { id: 'measures', label: t('Measures') },
] as const

export function useGoalsTab(routeTab?: GoalsTab): GoalsTab {
  const stored = usePreferredGoalsTab()
  return routeTab ?? stored
}

export function selectGoalsTab(next: GoalsTab, go: typeof navigate = navigate) {
  go(next === 'goals' ? { view: 'goals', entryTab: next } : { view: 'goals', tab: next },
    { onNavigate: () => rememberGoalsTab(next) })
}
