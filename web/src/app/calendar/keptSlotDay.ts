// The open slot's own day when the grid no longer shows it (fork: slot-dialog): a resize, a date
// change or a synced move took it out of the range. Built from the same live data, Show menu and
// filters as the grid's days, so the dialog's rows, habits and counts stay as the grid would draw them.
import { useMemo } from 'react'
import { calendarTasks } from '../../lib/calendar'
import { calendarDays, type DayData } from '../../lib/calendarDays'
import type { CalendarShow } from '../../lib/calendarShow'
import type { Project, Task } from '../../lib/types'
import { useCalendarProjections } from './projections'
import type { CalendarChrome } from './useCalendarChrome'
import { useDrawn } from './useCalendarChrome'
import { useSlotViews, withSlotLoad } from './useCalendarSlots'

const NO_DATES: readonly string[] = []

export interface KeptDayInputs {
  allTasks: readonly Task[]
  rawTasks: readonly Task[]
  taskMap: ReadonlyMap<string, Task>
  projects: readonly Project[]
  chrome: CalendarChrome
  show: CalendarShow
  showCompleted: boolean
  today: string
  zone: string | undefined
  loaded: boolean
  inHabit: (task: Task) => boolean
}

/** The day of `date` as the grid builds it; undefined while `date` is null (the hooks still run, on today). */
export function useKeptSlotDay(date: string | null, i: KeptDayInputs): DayData | undefined {
  const d = date ?? i.today
  const dates = useMemo(() => (date ? [date] : NO_DATES), [date])
  const shown = useMemo(() => calendarTasks(i.allTasks as Task[], i.projects as Project[], d, d, i.showCompleted), [i.allTasks, i.projects, d, i.showCompleted])
  const { drawn } = useDrawn(i.chrome, shown, i.allTasks, i.projects, d, d)
  const { slotViews, allSlots } = useSlotViews(dates, i.taskMap, i.today, i.loaded, i.show)
  const { projections, own } = useCalendarProjections({ raw: i.rawTasks as Task[], viewed: i.taskMap, projects: i.projects as Project[], keeps: i.chrome.keeps, reminderInstances: true, hueOf: i.chrome.color.hueOf, today: i.today, from: d, to: d, zone: i.zone, own: { drawn, shown } })
  const { show, zone, inHabit } = i
  return useMemo(() => (date ? withSlotLoad(calendarDays(dates, show.drawn(own.drawn), [], zone, slotViews, show.projections(projections), inHabit), allSlots)[0] : undefined), [date, dates, own.drawn, zone, slotViews, projections, inHabit, show, allSlots])
}
