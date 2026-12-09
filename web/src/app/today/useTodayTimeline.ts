// Today as one day (OpenSpec change today-timeline): connects the day's timed habits and
// calendar events to Today's list. The placing and the choice of Up next are pure
// (lib/dayTimeline.ts); this hook only gathers their inputs and says where the rest
// stays: habits without a time or part in the strip, all-day events above the list.
import { useMemo } from 'react'
import { eventEntries, habitEntries, placeDayEntries, type DayEntry } from '../../lib/dayTimeline'
import { localDueOf } from '../../lib/dates'
import type { ListDisplay } from '../../lib/listDisplay'
import type { ListGroup } from '../../lib/listGroups'
import { useSlotStart } from '../../lib/slots'
import type { Task } from '../../lib/types'
import type { TodayCalendar } from '../calendar/TodayAgenda'
import { stripHabits } from '../habits/TodayStrip'

export interface TodayTimeline {
  /** The list's groups, with the entries placed in Today's day groups when the layout follows the clock. */
  groups: ListGroup[]
  /** Every timed habit and event of the day, for Up next, whatever the layout. */
  entries: DayEntry[]
  /** The habits shown in the list, which the strip leaves out. */
  inList: ReadonlySet<string>
  /** The agenda above the list: its timed events leave it while they are in the list. */
  cal: TodayCalendar
}

const NONE: ReadonlySet<string> = new Set()

/**
 * Whether Today's layout follows the clock (D1): grouped by Time of day and ordered by Due
 * date, ascending. Any other grouping or order keeps the strip and the agenda as they were.
 */
export function followsClock(display: Pick<ListDisplay, 'groupBy' | 'sortBy' | 'sortDir'> | undefined): boolean {
  return (display?.groupBy ?? 'day') === 'day' && (display?.sortBy ?? 'due') === 'due' && display?.sortDir !== 'desc'
}

export function useTodayTimeline(o: {
  active: boolean
  groups: ListGroup[]
  display: ListDisplay | undefined
  today: string
  /** Day parts on for the account (day-parts D3). */
  parts: boolean
  /** Habits on and shown in Today's strip (habits-home D3). */
  habits: boolean
  allTasks: readonly Task[]
  /** Today's events, and whether the account shows them on Today (today-agenda D1). */
  agenda: { cal: TodayCalendar; toggle: boolean | undefined }
}): TodayTimeline {
  const { active, groups, display, today, parts, habits, allTasks, agenda } = o
  const slotStart = useSlotStart()
  const entries = useMemo(() => {
    if (!active) return []
    const strip = habits ? stripHabits(allTasks, today) : []
    // A habit kept today goes back to the strip as a filled card: only those still to do are rows (fork: kept-habit-card).
    const toDo = strip.filter((h) => !h.kept).map((h) => h.task)
    // Display options' Calendar events in the list: off keeps the events above the list (fork: today-timeline-polish).
    const inline = display?.eventsInline !== false
    return [...habitEntries(toDo, new Set()), ...(agenda.toggle && inline ? eventEntries(agenda.cal.timed) : [])]
  }, [active, habits, allTasks, today, agenda.toggle, agenda.cal.timed, display?.eventsInline])
  const clock = active && followsClock(display)
  return useMemo(() => {
    if (!clock || entries.length === 0) return { groups, entries, inList: NONE, cal: agenda.cal }
    // A task's place in the day: its due time, else its calendar slot's start (slot-list-order D1).
    const timeOf = (task: Task) => localDueOf(task.due)?.time ?? slotStart?.(task) ?? null
    return {
      groups: placeDayEntries(groups, entries, { today, parts, timeOf }),
      entries,
      inList: new Set(entries.flatMap((e) => (e.kind === 'habit' ? [e.task.id] : []))),
      cal: entries.some((e) => e.kind === 'event') ? { ...agenda.cal, timed: [], listed: agenda.cal.timed.length } : agenda.cal,
    }
  }, [clock, entries, groups, today, parts, slotStart, agenda.cal])
}
