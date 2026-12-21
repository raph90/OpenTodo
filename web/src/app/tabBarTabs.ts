// The phone tab bar's tabs (fork: tab-bar-choice): the destinations a tab can hold, with
// their names, icons and routes, and the three the bar shows on this device.
import { useMemo } from 'react'
import { destinationsIn, tabBarDestinations } from '../lib/appearance'
import { readCalendarMode } from '../lib/calendarMode'
import { useFeatures } from '../lib/features'
import { useHabitsEnabled } from '../lib/habitPrefs'
import { msg, t } from '../lib/i18n'
import { useUserPrefsRow } from '../lib/localData'
import { resolveTabs, useTabChoice, type TabChoice } from '../lib/tabBar'
import type { IconName } from '../ui'
import type { Route } from './router'

const CALENDAR_VIEWS = new Set<Route['view']>(['day', 'week', 'days', 'month', 'quarter', 'plan'])
const VIEWS_PAGES = new Set<Route['view']>(['views', 'filter', 'waiting', 'someday', 'assigned'])

/** Each destination a tab can hold: its name, its icon (the sidebar's), and where it goes. */
export const TAB_META: Record<TabChoice, { label: string; icon: IconName; route: () => Route }> = {
  inbox: { label: msg('Inbox'), icon: 'inbox', route: () => ({ view: 'inbox' }) },
  today: { label: msg('Today'), icon: 'sun', route: () => ({ view: 'today' }) },
  upcoming: { label: msg('Upcoming'), icon: 'calendar-days', route: () => ({ view: 'upcoming' }) },
  anytime: { label: msg('Anytime'), icon: 'coffee', route: () => ({ view: 'anytime' }) },
  // The Calendar opens in the mode this device used last, as the sidebar's does.
  calendar: { label: msg('Calendar'), icon: 'calendar-range', route: () => ({ view: readCalendarMode() }) as Route },
  habits: { label: msg('Habits'), icon: 'leaf', route: () => ({ view: 'habits' }) },
  views: { label: msg('Views'), icon: 'rows-3', route: () => ({ view: 'views' }) },
  focus: { label: msg('Focus'), icon: 'clock', route: () => ({ view: 'focus' }) },
}

export const tabLabel = (id: TabChoice): string => t(TAB_META[id].label)

/** Whether `route` is the tab's destination: any calendar mode for Calendar, a saved or built-in view for Views. */
export function tabActive(id: TabChoice, route: Route): boolean {
  if (id === 'calendar') return CALENDAR_VIEWS.has(route.view)
  if (id === 'views') return VIEWS_PAGES.has(route.view)
  return route.view === id
}

/** The destinations a tab may hold here: not those of a feature the workspace has off, nor Habits while habits are off. */
export function useTabAvailable(): (id: TabChoice) => boolean {
  const on = useFeatures()
  const habits = useHabitsEnabled()
  return useMemo(() => (id: TabChoice) => destinationsIn([id], on).length > 0 && (habits || id !== 'habits'), [on, habits])
}

/** The bar's three tabs on this device: the saved choice, else Inbox, Today and Upcoming in the user's order. */
export function useTabBarTabs(): TabChoice[] {
  const prefs = useUserPrefsRow()
  const saved = useTabChoice()
  const available = useTabAvailable()
  return useMemo(() => resolveTabs(saved, tabBarDestinations(prefs), available), [saved, prefs, available])
}
