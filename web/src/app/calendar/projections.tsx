// Projected occurrences in Day, Week, Month and Upcoming (OpenSpec change
// series-occurrences, design D3, D4, D6): the selection of the
// series a view draws (the calendar's scope and filter apply to the series), and the
// item every view draws one with. A projection is never selected with j and k or
// written by being drawn; activating it opens the occurrence panel for its date.
// Acting on it (series-exceptions D4): its menu (right-click, long press, Shift+F10,
// the menu key) and, for those who may edit the series, a drag that moves this
// occurrence alone. The menu loads on first use.
import { Suspense, useCallback, useMemo, useRef, useState } from 'react'
import { refocus } from './refocus'
import { lazy } from '../../lib/lazy'
import { formatDate, formatTime as formatWallTime } from '../../lib/dates'
import { beginDrag, swallowNextClick } from '../../lib/dnd'
import { formatMinutes } from '../../lib/duration'
import { t } from '../../lib/i18n'
import { useHabitInstances, useMembershipMap, useRemindersOf } from '../../lib/localData'
import { instanceSeriesIds, MAX_PROJECTIONS, projectedOccurrences, withReminderInstances, type Projection } from '../../lib/occurrences'
import { dayInstances, instanceId, movedTimes, placementsOf, placementsToday } from '../../lib/habitInstances'
import type { CalendarTask } from '../../lib/calendarDays'
import { isOpenHabit, recordedOn } from '../../lib/habits'
import { archivedIds, listed } from '../../lib/dayLists'
import { habitTimesOf } from '../../lib/habitTimes'
import { occurrenceId } from '../../lib/ids'
import { planSeries } from '../../lib/plan'
import { roleOf } from '../../lib/sharing'
import type { Project, Task } from '../../lib/types'
import { Icon, Tooltip, type HueName } from '../../ui'
import { useCalendarProjectionsOn } from './projectionSwitches'
import { act } from '../actionError'
import { setPanelTaskId } from '../panel'
import { startHold } from './hold'
import { noteHold, stillHold } from './habitBlock'

const OccurrenceMenu = lazy(() => import('./occurrenceMenu'))
const InstanceBlockMenu = lazy(() => import('./habitBlockMenu').then((m) => ({ default: m.InstanceBlockMenu })))

/**
 * The projections a view draws over [from, to]: every open series outside archived
 * projects that `keeps` (the calendar's scope and filter, on the viewed row) keeps;
 * none while `on` is false. `raw` are the stored rows (the walk and the record count
 * read them), `viewed` the same rows in the viewer's zone by id.
 */
function useProjections({ on, raw, viewed, projects, keeps, today, from, to, zone, reminderInstances = false }: {
  on: boolean
  raw: readonly Task[]
  viewed: ReadonlyMap<string, Task>
  projects: readonly Pick<Project, 'id' | 'archived'>[]
  keeps?: (task: Task) => boolean
  today: string
  from: string
  to: string
  zone?: string
  /**
   * Day and Week: a habit with several reminder times gets a block at each (fork: habit-reminder-instances);
   * one made of instances, a block per instance (habit-times D6).
   */
  reminderInstances?: boolean
}) {
  const memberships = useMembershipMap()
  const habitIds = useMemo(() => (on && reminderInstances ? raw.filter((x) => x.habit && !x.deleted_at && !x.completed_at).map((x) => x.id) : []), [on, reminderInstances, raw])
  const reminders = useRemindersOf(habitIds)
  const records = useHabitInstances()
  const moved = useMemo(() => movedTimes(records, today), [records, today])
  const projections = useMemo((): Projection[] => {
    if (!on || from > to) return []
    const series = planSeries(raw, projects).filter((task) => !keeps || keeps(viewed.get(task.id) ?? task))
    const projectOf = new Map(series.map((s) => [s.id, s.project_id]))
    // Who may act on a projection (series-exceptions D4): an editor of a calendar series.
    const projected = projectedOccurrences(series, raw, today, from, to, zone)
      .map((p) => ({ ...p, actionable: !p.afterCompletion && roleOf(projectOf.get(p.seriesId), memberships) !== 'viewer' }))
    if (!reminderInstances) return projected
    const timesOf = (x: Task) => habitTimesOf(x, reminders)
    const instancesOf = (x: Task, date: string) => dayInstances(x.id, date, timesOf(x), records)
    // The day record (Skip this day, a whole-day check-in from an older device) for a day without instance records.
    const rows = new Map(raw.map((x) => [x.id, x]))
    const dayStateOf = (x: Task, date: string) => {
      const r = rows.get(occurrenceId(x.id, date))
      return !r || r.deleted_at || !r.completed_at ? null : r.skipped ? 'skipped' as const : r.tiny ? 'tiny' as const : 'done' as const
    }
    // Today's instances are acted on by an editor of the habit (series-exceptions D4's rule).
    // The days each habit has live instance records on, for days the projections do not reach (#42 C12).
    const recordDates = new Map<string, Set<string>>()
    for (const r of records) {
      if (r.deleted_at || !r.series_id || !r.date) continue
      const days = recordDates.get(r.series_id)
      if (days) days.add(r.date)
      else recordDates.set(r.series_id, new Set([r.date]))
    }
    const recordDatesOf = (x: Task) => [...(recordDates.get(x.id) ?? [])]
    return withReminderInstances(projected, series, timesOf, from, to, instancesOf, today, dayStateOf, recordedOn(raw), recordDatesOf)
      .map((p) => {
        if (p.date !== today || !p.habit) return p
        const editor = roleOf(projectOf.get(p.seriesId), memberships) !== 'viewer'
        if (p.instance) return editor ? p : { ...p, actionable: false }
        // Older and amount habits share a check-in across their reminder blocks.
        if (p.time && p.id.includes('~') && rows.get(p.seriesId)?.due?.date === today) {
          return { ...p, time: moved(p.seriesId, p.time), movableReminder: editor }
        }
        return p
      })
  }, [on, raw, viewed, projects, keeps, today, from, to, zone, memberships, reminderInstances, reminders, records, moved])
  return { projections, moved, records }
}

/**
 * What Day, Week and Month draw: the projections over [from, to] while the device's
 * calendar switch is on, and the hue of each one, its series' under Colour by. With
 * `own` (the grid's drawn and capacity tasks), `own` comes back less the habits drawn
 * from their instances (habit-times D6, withoutInstanceHabits).
 */
export function useCalendarProjections(args: Omit<Parameters<typeof useProjections>[0], 'on'> & { hueOf: (task: Task) => HueName; own?: { drawn: Task[]; shown: Task[] } }) {
  const on = useCalendarProjectionsOn()
  const { projections: predicted, moved, records } = useProjections({ ...args, on })
  const { raw, viewed, hueOf, own: tasks, today, from, to, projects, keeps } = args
  const grid = !!tasks
  // Today's placed untimed habits: one block, keyed by the series, for a habit placed once a day; a
  // block per placement, with the row kept while one is left, for one placed several times (calendar-habit-placements D3).
  const { placements, several } = useMemo(() => {
    const placed = new Map<string, CalendarTask>()
    const several = new Map<string, { left: number }>()
    if (!grid || today < from || today > to) return { placements: placed, several }
    const archived = archivedIds(projects)
    const recorded = recordedOn(raw)
    const seen = new Set<string>()
    for (const r of records) {
      if (r.date !== today || r.deleted_at || !r.moved_to || r.outcome !== 'open' || seen.has(r.series_id)) continue
      const task = viewed.get(r.series_id)
      if (!task || !isOpenHabit(task) || !task.due || task.due.date > today || task.due.time || !listed(task, archived)) continue
      const n = placementsOf(task, task.habit_times ?? [])
      // Placed once a day, today's row itself moves (place, below); an earlier row gets its block here.
      if (n === 1 && (r.time || task.due.date === today)) continue
      seen.add(task.id)
      if (recorded(task, today)) continue
      if (n === 1) { placed.set(task.id, placedHabit(task, today, r.moved_to)); continue }
      const all = placementsToday(task.id, records, today, n)
      for (const p of all) placed.set(p.record.id, placedHabit(task, today, p.record.moved_to!, p.key))
      several.set(task.id, { left: n - all.length })
    }
    return { placements: placed, several }
  }, [grid, from, to, today, projects, raw, viewed, records])
  // Today's untimed row of a placed habit leaves: placed once, or every placement made (calendar-habit-placements D3).
  const projections = useMemo(() => placements.size ? predicted.filter((p) => p.date !== today || !!p.time || !(placements.has(p.seriesId) || several.get(p.seriesId)?.left === 0)) : predicted, [predicted, placements, several, today])
  // A habit placed several times a day: its today row, the task or an overdue habit's projection, places the next (D4).
  const placesSeveral = useCallback((seriesId: string) => { const task = viewed.get(seriesId); return !!task && isOpenHabit(task) && !task.due?.time && placementsOf(task, task.habit_times ?? []) > 1 }, [viewed])
  const hue = useCallback((p: Projection) => { const series = viewed.get(p.seriesId); return series ? hueOf(series) : undefined }, [viewed, hueOf])
  const own = useMemo(() => {
    // A habit placed several times keeps its row until every placement is made (calendar-habit-placements D3).
    const place = (rows: Task[]): CalendarTask[] => withoutInstanceHabits(rows, projections, today).filter((task) => several.get(task.id)?.left !== 0).map((task) => {
      const due = task.due
      if (!task.habit || task.completed_at || due?.date !== today || several.has(task.id)) return task
      // An untimed habit placed today has a block at its placed time (today-habit-deck D3).
      const time = moved(task.id, due.time ?? '')
      if (!time || time === due.time) return task
      return due.time ? { ...task, due: { ...due, time } } : placedHabit(task, today, time)
    })
    const added = [...placements.values()]
    return { drawn: place(tasks?.drawn ?? []).concat(keeps ? added.filter(keeps) : added), shown: place(tasks?.shown ?? []).concat(added) }
  }, [tasks?.drawn, tasks?.shown, projections, today, moved, placements, several, keeps])
  return { projections, hue, own, placesSeveral }
}

function placedHabit(task: Task, date: string, time: string, key?: string): CalendarTask {
  return { ...task, due: { date, time }, placement: { id: instanceId(task.id, date, key ?? ''), seriesId: task.id, date, time, ...(key === undefined ? {} : { key }) } }
}

/**
 * The tasks a Day or Week grid draws, less a habit drawn from its instances (habit-times D6):
 * its own block and today's record stand for its instances, which are drawn instead.
 */
export function withoutInstanceHabits(tasks: Task[], projections: readonly Projection[], today: string): Task[] {
  const ids = instanceSeriesIds(projections)
  if (ids.size === 0) return tasks
  return tasks.filter((x) => !ids.has(x.id) && !(x.series_id && ids.has(x.series_id) && x.due?.date === today))
}

/** "Study, repeating, projected, Thursday, October 15 18:00": a projection's accessible name (design D3). */
export function projectionLabel(p: Projection): string {
  const when = [formatDate(p.date, 'full'), p.time ? formatWallTime(p.time) : ''].filter(Boolean).join(' ')
  return [p.title || t('Untitled'), t('repeating, projected'), when, p.estimate_minutes ? formatMinutes(p.estimate_minutes) : ''].filter(Boolean).join(', ')
}

/** A capped series' note ("Showing the next 31 occurrences"): its projections' tooltip, a part of their name and the heading of their menu. */
export const cappedNote = (p: Projection): string | undefined => (p.capped ? t('Showing the next {n} occurrences', { n: MAX_PROJECTIONS }) : undefined)

/** Focus is on a projection: the views' "open the selected task" Enter stands back for its own click. */
export function isProjectionTarget(target: EventTarget | null): boolean {
  const el = target as Element | null
  return !!el && typeof el.closest === 'function' && !!el.closest('[data-projected],[data-plan-projected]')
}

/** Open the occurrence panel of a projection: the series on This occurrence for its date (series-exceptions D5). */
export function openProjection(p: Projection): void {
  setPanelTaskId(p.seriesId, p.occurrence)
}

/** Move a projection's occurrence alone to a day (and time), with Undo (series-exceptions D4). */
export function moveProjectionTo(p: Pick<Projection, 'seriesId' | 'occurrence'>, date: string, time?: string | null, onMoved?: (recordId: string) => void): Promise<void> {
  return import('./occurrenceMenu').then((m) => m.moveProjection(p, date, time, onMoved))
}

/**
 * A Day or Week drop of a projection (its drag carries the projection's id): true when it was one.
 * A habit instance's block (`~HHMM`, its set time) moves that instance within its day (habit-times D4);
 * dropped on another day or the lane it snaps back.
 * `onLane` gets the occurrence's record once one lands in a lane, so the view can select it (calendar-allday-fold D5).
 */
export function commitProjectionDrop(id: string, target: { type: string; date?: string; start?: number }, hhmm: (minutes: number) => string, onLane?: (recordId: string) => void): boolean {
  if (!id.startsWith('proj:')) return false
  const tilde = id.indexOf('~')
  if (tilde >= 0) {
    const at = id.slice(tilde + 1)
    const [seriesId, date] = [id.slice('proj:'.length, id.lastIndexOf(':', tilde)), id.slice(id.lastIndexOf(':', tilde) + 1, tilde)]
    if (target.type === 'slot' && target.date === date && target.start !== undefined) act(moveInstanceTo(seriesId, `${at.slice(0, 2)}:${at.slice(2)}`, hhmm(target.start)))
    return true
  }
  const occurrence = id.slice(id.lastIndexOf(':') + 1)
  const seriesId = id.slice('proj:'.length, id.lastIndexOf(':'))
  if (target.type === 'slot' && target.date && target.start !== undefined) act(moveProjectionTo({ seriesId, occurrence }, target.date, hhmm(target.start)))
  else if (target.type === 'lane' && target.date) act(moveProjectionTo({ seriesId, occurrence }, target.date, null, onLane))
  return true
}

/**
 * A habit's own block dropped on a time of today (true when it was one): a timed habit moves today's
 * time (habit-times D4); an untimed one, from the top row or its placed block, is placed for today
 * only (today-habit-deck D5). Anything else is the plain task drop.
 */
export function commitHabitDrop(task: Task | undefined, target: { type: string; date?: string; start?: number }, today: string, hhmm: (minutes: number) => string, habitDate?: string, key?: string): boolean {
  if (!task?.habit || !task.due || (habitDate ?? task.due.date) !== today || target.type !== 'slot' || target.date !== today || target.start === undefined) return false
  const to = hhmm(target.start)
  if (task.due.time) act(moveInstanceTo(task.id, task.due.time, to))
  else act(import('../habits/HabitPlace').then((m) => m.placeWithUndo(task.id, task.title || t('Untitled'), to, key)))
  return true
}

/** Move one of today's habit instances to a time that day, with Undo (habit-times D4). */
export function moveInstanceTo(seriesId: string, time: string, to: string): Promise<void> {
  return import('../habits/habitUndo').then((m) => m.moveInstanceWithUndo(seriesId, time, to))
}

/** An untimed habit placed several times a day: its today row, dropped on a slot's time, places the next there, not the series into the slot (PR 222 review). */
export const placedSeveral = (task: Task | undefined): boolean => !!task?.habit && !task.completed_at && !task.due?.time && placementsOf(task, task.habit_times ?? []) > 1

/** The series of today's untimed projection of a habit placed several times a day (an overdue habit's row), dragged (calendar-habit-placements D4). */
export function severalSeriesOf(id: string, today: string, placesSeveral: (seriesId: string) => boolean): string | undefined {
  if (!id.startsWith('proj:') || id.includes('~')) return undefined
  const series = id.slice('proj:'.length, id.lastIndexOf(':'))
  return id.slice(id.lastIndexOf(':') + 1) === today && placesSeveral(series) ? series : undefined
}

/** A Month or Plan drag of a projection: dropped on a day, the occurrence moves there alone. */
export function dayDrag(p: Projection): (e: React.PointerEvent) => void {
  return (e) => {
    beginDrag(e, { label: p.title || t('Untitled'), onDrop: (key) => { if (key.startsWith('day:') && key.slice(4) !== p.date) act(moveProjectionTo(p, key.slice(4))) } })
  }
}

/** Whether a drag may move it: an actionable projection, a habit instance's only while pending (a done block stays put). */
const movable = (p: Projection): boolean => (!!p.actionable || !!p.movableReminder) && !p.done && !p.skipped

/**
 * A projection's gestures (series-exceptions D4): its menu at a right-click, a long
 * press, Shift+F10 or the menu key; with `onDrag`, a mouse or pen drag for those who
 * may act on it (a finger's press is the long press, so it scrolls or opens the menu).
 * One of today's habit instances follows the habit block instead (fork habit-calendar-menu,
 * ruling R12): a finger's long press drags it, a still hold opens its menu where the finger lifts.
 */
export function useProjectionMenu(p: Projection, onDrag?: (e: React.PointerEvent) => void, onOpen?: () => void) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const back = useRef<HTMLElement | null>(null)
  const habit = !!p.instance && !!p.actionable
  const handlers = {
    /** Opens the menu at a point (a row's actions button); `from`, the button that opened it, gets focus back. */
    openAt: (x: number, y: number, from?: HTMLElement) => { back.current = from ?? null; setAt({ x, y }) },
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); setAt({ x: e.clientX, y: e.clientY }) },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (!((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu')) return
      e.preventDefault()
      e.stopPropagation()
      const r = e.currentTarget.getBoundingClientRect()
      // The element that had focus (a row's button), not the row the key bubbled to.
      back.current = e.target instanceof HTMLElement ? e.target : e.currentTarget
      setAt({ x: r.left, y: r.bottom })
    },
    onPointerUp: habit ? (e: React.PointerEvent) => { if (stillHold(e)) setAt({ x: e.clientX, y: e.clientY }) } : undefined,
    onPointerDown: (e: React.PointerEvent) => {
      if (habit) noteHold(e)
      if (e.pointerType === 'touch' && !habit && !p.movableReminder) {
        startHold(e, (x, y) => {
          // The release that follows is not a tap.
          window.addEventListener('pointerup', () => swallowNextClick(), { capture: true, once: true })
          setAt({ x, y })
        })
        return
      }
      if (onDrag && movable(p)) {
        e.stopPropagation()
        onDrag(e)
      }
    },
  }
  // One of today's habit instances (habit-times D6): the habit's menu on that instance.
  const Menu = p.instance && p.actionable ? InstanceBlockMenu : OccurrenceMenu
  const menu = at ? <Suspense fallback={null}><Menu p={p} x={at.x} y={at.y} onClose={() => { setAt(null); refocus(back.current) }} onOpen={onOpen} /></Suspense> : null
  return { handlers, menu }
}

/**
 * One projection as a row (a Day/Week lane chip, a Month row, an agenda or Upcoming
 * row) or, with `style`, as a positioned block of the Day and Week grid. A button: Tab
 * reaches it, click, tap or Enter opens the occurrence panel; its menu and, with
 * `onDrag`, a drag act on this occurrence alone (series-exceptions D4).
 */
export function ProjectedItem({ p, hue, variant, style, className = '', onDrag }: {
  p: Projection
  hue?: HueName
  variant: 'block' | 'row' | 'large'
  style?: React.CSSProperties
  className?: string
  onDrag?: (e: React.PointerEvent) => void
}) {
  const { handlers, menu } = useProjectionMenu(p, onDrag)
  const block = variant === 'block'
  const size = variant === 'large' ? 'title-phone-row min-h-11 px-2 py-1 text-body' : block ? 'px-1.5 py-0.5 text-meta' : 'min-h-6 px-1.5 py-0.5 text-meta'
  const note = cappedNote(p)
  const item = (
    <button type="button" data-projected={p.id} data-hue={hue} style={style} aria-haspopup="menu" aria-keyshortcuts="Shift+F10"
      data-projection-movable={onDrag && movable(p) ? '' : undefined}
      data-instance-done={p.done ? '' : undefined} data-instance-skipped={p.skipped ? '' : undefined}
      onClick={() => openProjection(p)} {...handlers}
      className={`ui-block ui-block--projected ${p.done || p.skipped ? 'ui-block--past' : ''} ${block ? 'absolute z-raised flex flex-col overflow-hidden' : 'ui-block--row flex w-full items-center'} touch-manipulation gap-1 text-start ${size} ${className}`}>
      <span className="sr-only">{[projectionLabel(p), p.done ? t('(completed)') : p.skipped ? t('skipped') : '', note].filter(Boolean).join(', ')}</span>
      <span aria-hidden className={`flex min-w-0 ${variant === 'large' ? 'flex-1 items-baseline gap-2' : block ? 'items-center gap-1' : 'flex-1 items-center gap-1'}`}>
        {/* The phone agenda's time column, as its task rows have. */}
        {variant === 'large' && <span className="w-14 shrink-0 text-meta tabular-nums">{p.time ? formatWallTime(p.time) : t('all day')}</span>}
        <Icon name={p.done ? 'check' : 'repeat'} size="xs" className="shrink-0" />
        {variant === 'row' && p.time && <span className="shrink-0 tabular-nums">{formatWallTime(p.time)}</span>}
        <span className={`min-w-0 flex-1 ${variant === 'large' ? 'title-phone' : 'truncate'} ${p.done || p.skipped ? 'line-through' : ''}`}>{p.title || t('Untitled')}</span>
      </span>
      {!block && p.estimate_minutes ? <span aria-hidden className="ms-auto shrink-0 text-hint tabular-nums">{formatMinutes(p.estimate_minutes)}</span> : null}
    </button>
  )
  // A capped series says so (design D2): "Showing the next 31 occurrences".
  return <>{note ? <Tooltip label={note}>{item}</Tooltip> : item}{menu}</>
}
