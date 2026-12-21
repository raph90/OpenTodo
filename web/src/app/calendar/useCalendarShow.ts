// The Show menu's filter for the grid views (fork: calendar-show-filter).
import { useMemo } from 'react'
import { calendarHidden, calendarShow, type CalendarShow } from '../../lib/calendarShow'
import type { Task } from '../../lib/types'

export function useCalendarShow(taskMap: ReadonlyMap<string, Task>): CalendarShow {
  const hidden = calendarHidden.use()
  return useMemo(() => calendarShow(hidden, (id) => taskMap.get(id)), [hidden, taskMap])
}
