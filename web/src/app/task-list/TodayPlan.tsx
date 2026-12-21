// "Plan from a list" in Today's menu (fork: today-plan-list): opens or closes the calendar's
// planning list, loaded on first use so Today's first load stays as it was.
import { Suspense, useState } from 'react'
import { lazy } from '../../lib/lazy'
import { usePanelOccupantKey } from '../panel'
import { t } from '../../lib/i18n'
import { MenuItem } from '../../ui'

export function TodayPlanItem() {
  const planOpen = usePanelOccupantKey() === 'calendar-plan'
  return <MenuItem label={planOpen ? t('Hide the planning list') : t('Plan from a list')} icon="list" data-today-plan
    onSelect={() => { void import('../calendar/PlanPanel').then((m) => m.togglePlanPanel()) }} />
}

const TodayPlanHost = lazy(() => import('./TodayPlanHost'))

/**
 * Today's actions for the planning list, loaded once the list opens on this visit and kept, so a
 * task opened from the list gives the slot back to the list when it closes.
 */
export function TodayPlanSlot() {
  const open = usePanelOccupantKey() === 'calendar-plan'
  const [used, setUsed] = useState(open)
  if (open && !used) setUsed(true)
  if (!used) return null
  return <Suspense fallback={null}><TodayPlanHost /></Suspense>
}
