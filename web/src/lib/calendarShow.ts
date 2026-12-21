// What the Day, Week and Days grids show (fork: calendar-show-filter): tasks, repeating
// items, habits, slots and frames, each switched off on this device from the Show menu.
// Calendar events keep their own switch (calendar-feeds "Show calendar events").
import { createStoredValue } from './deviceStorage'
import type { Task } from './types'

export type ShowKind = 'tasks' | 'repeating' | 'habits' | 'slots' | 'frames'
export const SHOW_KINDS: readonly ShowKind[] = ['tasks', 'repeating', 'habits', 'slots', 'frames']

/** The kinds stored as hidden under `ot.calendar.hidden`, comma-separated; unknown names are dropped. */
export function parseHidden(raw: string | null): ReadonlySet<ShowKind> {
  return new Set((raw ?? '').split(',').filter((k): k is ShowKind => (SHOW_KINDS as readonly string[]).includes(k)))
}

/** The kinds hidden on this device; none by default. Never synced. */
export const calendarHidden = createStoredValue<ReadonlySet<ShowKind>>('ot.calendar.hidden', {
  parse: parseHidden,
  serialize: (s) => (s.size === 0 ? null : SHOW_KINDS.filter((k) => s.has(k)).join(',')),
}, { crossTab: true })

/** Shows or hides one kind. */
export function setShown(hidden: ReadonlySet<ShowKind>, kind: ShowKind, shown: boolean): void {
  const next = new Set(hidden)
  if (shown) next.delete(kind)
  else next.add(kind)
  calendarHidden.set(next)
}

/**
 * The kind a drawn task belongs to: a habit (its series, a check-in or a placement of one),
 * a repeating task (a series or one of its occurrences), or a task.
 */
export function showKindOf(task: Pick<Task, 'habit' | 'recurrence' | 'series_id'>, seriesOf: (id: string) => Pick<Task, 'habit'> | undefined): 'tasks' | 'repeating' | 'habits' {
  const series = task.series_id ? seriesOf(task.series_id) : undefined
  if (task.habit || series?.habit) return 'habits'
  if (task.recurrence || task.series_id) return 'repeating'
  return 'tasks'
}

/** What the grid keeps under the hidden kinds (Day, Week and Days). */
export interface CalendarShow {
  slots: boolean
  frames: boolean
  drawn: <T extends Pick<Task, 'habit' | 'recurrence' | 'series_id'>>(list: readonly T[]) => readonly T[]
  projections: <P extends { habit?: true }>(list: readonly P[]) => readonly P[]
  /** The all-day strip's deadlines by date, without the hidden kinds. */
  deadlines: <T extends Pick<Task, 'habit' | 'recurrence' | 'series_id'>>(byDate: ReadonlyMap<string, T[]>) => Map<string, T[]>
}

/** The filter for `hidden`; `seriesOf` names a check-in's or an occurrence's series. */
export function calendarShow(hidden: ReadonlySet<ShowKind>, seriesOf: (id: string) => Pick<Task, 'habit'> | undefined): CalendarShow {
  const none = hidden.size === 0
  return {
    slots: !hidden.has('slots'),
    frames: !hidden.has('frames'),
    drawn: (list) => (none ? list : list.filter((x) => !hidden.has(showKindOf(x, seriesOf)))),
    projections: (list) => (none ? list : list.filter((p) => !hidden.has(p.habit ? 'habits' : 'repeating'))),
    deadlines: (byDate) => new Map([...byDate].map(([date, list]) => [date, none ? list : list.filter((x) => !hidden.has(showKindOf(x, seriesOf)))] as const).filter(([, list]) => list.length > 0)),
  }
}
