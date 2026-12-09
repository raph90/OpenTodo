// Today's entry renderer (fork: today-timeline): one keyed row per timed habit or event, for the
// list's groups. The rows load lazily, outside the first load (bundle budget); until they have,
// a group shows its tasks only.
import { Suspense, useCallback, useMemo } from 'react'
import type { DayEntry } from '../../lib/dayTimeline'
import { lazy } from '../../lib/lazy'
import type { Project } from '../../lib/types'
import type { TodayCalendar } from '../calendar/TodayAgenda'
import { useNowMinutes } from '../calendar/useNowMinutes'
import type { DayEntryContext } from './DayEntryRow'

const DayEntryRow = lazy(() => import('./DayEntryRow'))

/** The renderer for Today and Upcoming (undefined on other lists). */
export function useDayEntryRenderer(active: boolean, cal: TodayCalendar, zone: string | undefined, projects: readonly Project[], slotsOff?: string, view = 'today') {
  const now = useNowMinutes()
  const byId = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const ctx = useMemo((): DayEntryContext => ({ subMap: cal.subMap, zone, now, projectOf: (id) => (id ? byId.get(id) : undefined), slotsOff, view }), [cal.subMap, zone, now, byId, slotsOff, view])
  const render = useCallback((entry: DayEntry, separator: boolean) => <Suspense key={entry.key} fallback={null}><DayEntryRow entry={entry} ctx={ctx} separator={separator} /></Suspense>, [ctx])
  return active ? render : undefined
}
