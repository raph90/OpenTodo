// "Plan from a list" in Today's menu (fork: today-plan-list): opens or closes the calendar's
// planning list, loaded on first use so Today's first load stays as it was.
import { Suspense, useState } from 'react'
import { preloadable } from '../../lib/lazy'
import { SPLIT_QUERY, usePanelOccupantKey } from '../panel'
import { readPlanOpen } from '../calendar/planOpen'
import { t } from '../../lib/i18n'
import { act } from '../actionError'
import { MenuItem, useMediaQuery } from '../../ui'

const TodayPlanHost = preloadable(() => import('./TodayPlanHost'))

export function TodayPlanItem() {
  const planOpen = usePanelOccupantKey() === 'calendar-plan'
  return <MenuItem label={planOpen ? t('Hide the planning list') : t('Plan from a list')} icon="list" data-today-plan
    // Today's half loads first, so the list's s and drags work from its first frame.
    // A chunk that fails to load says so (actionError), not silently.
    onSelect={() => act(Promise.all([import('../calendar/PlanPanel'), TodayPlanHost.preload()]).then(([m]) => m.togglePlanPanel()))} />
}

/**
 * Today's actions for the planning list, loaded once the list opens on this visit and kept, so a
 * task opened from the list gives the slot back to the list when it closes.
 */
export function TodayPlanSlot() {
  // A list left open comes back on arrival from 1024 px, as on the calendar: the host reopens it.
  const listed = usePanelOccupantKey() === 'calendar-plan', wide = useMediaQuery(SPLIT_QUERY)
  const open = listed || (wide && readPlanOpen())
  const [used, setUsed] = useState(open)
  if (open && !used) setUsed(true)
  if (!used) return null
  return <Suspense fallback={null}><TodayPlanHost /></Suspense>
}
