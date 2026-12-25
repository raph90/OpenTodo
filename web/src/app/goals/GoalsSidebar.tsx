import { Suspense } from 'react'
import { t } from '../../lib/i18n'
import { lazy } from '../../lib/lazy'
import { SidebarItem } from '../../ui'
import { navigateFromSidebar, type Route } from '../router'
import { goalsTabs, selectGoalsTab, useGoalsTab } from './goalsTabs'

const ActiveGoals = lazy(() => import('./ActiveGoals'))
const tabIcons = { stats: 'chart-column', goals: 'flag', measures: 'trending-up' } as const

export function GoalsSidebar({ route, collapsed, onCloseDrawer, showActive = true }: { showActive?: boolean; route: Route; collapsed: boolean; onCloseDrawer?: () => void }) {
  const openId = route.view === 'goals' ? route.id : undefined
  const tab = useGoalsTab(route.view === 'goals' ? route.tab ?? route.entryTab : undefined)
  return (
    <div data-sidebar-goals>
      <nav className="space-y-0.5" aria-label={t('Goals and stats')} data-goals-links>
        {goalsTabs().map(({ id, label }) => (
          <SidebarItem key={id} icon={tabIcons[id]} label={label} collapsed={collapsed} data-destination="goals"
            active={route.view === 'goals' && !openId && !route.stat && !route.measure && tab === id}
            onClick={() => { selectGoalsTab(id, navigateFromSidebar); onCloseDrawer?.() }} />
        ))}
      </nav>
      {showActive && <Suspense fallback={null}><ActiveGoals openId={openId} collapsed={collapsed} /></Suspense>}
    </div>
  )
}
