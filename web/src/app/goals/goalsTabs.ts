import { rememberGoalsTab, usePreferredGoalsTab, type GoalsTab } from '../../lib/goalsTab'
import { t } from '../../lib/i18n'
import { currentRoute, goalsListTab, navigate } from '../router'

export const goalsTabs = () => [
  { id: 'stats', label: t('Stats') },
  { id: 'goals', label: t('Goals') },
  { id: 'measures', label: t('Measures') },
  { id: 'plan', label: t('Plan') },
] as const

export function useGoalsTab(routeTab?: GoalsTab): GoalsTab {
  const stored = usePreferredGoalsTab()
  return routeTab ?? stored
}

export function selectGoalsTab(next: GoalsTab, go: typeof navigate = navigate) {
  if (goalsListTab(currentRoute()) === next) return
  go(next === 'goals' ? { view: 'goals', entryTab: next } : { view: 'goals', tab: next },
    { onNavigate: () => rememberGoalsTab(next) })
}

/** The Goals tab a native sidebar entry's path asks for (sidebarView names it, sidebar-reorder), or null for any other path. */
export function goalsTabOfSidebarPath(path: string): GoalsTab | null {
  const m = /^\/goals\?tab=(goals|stats|measures)$/.exec(path)
  return m ? (m[1] as GoalsTab) : null
}
