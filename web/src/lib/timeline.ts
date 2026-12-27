// The project timeline's math (OpenSpec `month-and-timeline-views`, design D5, D6):
// pure functions from tasks to bars, axis columns, date shifts and dependency edges.
import { addDaysISO, daysBetweenISO, dueFromView, localDueOf } from './dates'
import type { Task } from './types'

export interface Span {
  from: string
  to: string
  /** The due day as seen in the viewer's zone, when the task has a due. */
  dueAt?: string
  deadlineAt?: string
  /** The deadline or the due day lies before today (the overdue tone, precision-boards-timeline D7). */
  late: boolean
  /** Days the task is late: since the deadline when it has passed, else since the due day; 0 when not late. */
  lateBy: number
}

type Dated = Pick<Task, 'due'> & { start?: string | null; deadline?: string | null }

/** A task's bar: earliest to latest of start, due (viewer's zone) and deadline; null for none or a `someday` start. */
export function spanOf(task: Dated, today: string, zone?: string): Span | null {
  const start = task.start ?? null
  if (start === 'someday') return null
  const due = task.due ? localDueOf(task.due, zone).date : undefined
  const deadline = task.deadline ?? undefined
  const dates = [start, due, deadline].filter((d): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()
  if (!dates.length) return null
  const missed = deadline && deadline < today ? deadline : due && due < today ? due : null
  return { from: dates[0], to: dates[dates.length - 1], dueAt: due, deadlineAt: deadline, late: !!missed, lateBy: missed ? daysBetweenISO(missed, today) : 0 }
}

export type Zoom = 'day' | 'week' | 'month' | 'quarter' | 'year'

/** The scales from finest to coarsest (timeline-scales). */
export const ZOOMS: readonly Zoom[] = ['day', 'week', 'month', 'quarter', 'year']

/** Pixels per day at each zoom. */
export const PX_PER_DAY: Record<Zoom, number> = { day: 32, week: 14, month: 5, quarter: 2, year: 1 }

/** The visible window (design D6): anchor − 4 weeks … anchor + 12 weeks at Days and Weeks, wider at the coarser scales. */
export const WINDOW_BEFORE_DAYS = 28
export const WINDOW_AFTER_DAYS = 84
const WINDOW: Record<Zoom, [number, number]> = {
  day: [WINDOW_BEFORE_DAYS, WINDOW_AFTER_DAYS], week: [WINDOW_BEFORE_DAYS, WINDOW_AFTER_DAYS],
  month: [62, 365], quarter: [183, 730], year: [365, 1826],
}

/** How far Earlier and Later (and [ ]) move the range at each zoom, in days. */
export const RANGE_STEP: Record<Zoom, number> = { day: 7, week: 28, month: 91, quarter: 182, year: 365 }

const ymd = (day: string) => day.split('-').map(Number) as [number, number, number]
const isoOf = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.toISOString().slice(0, 10)
}
/** The first day of the column `day` falls in, at a month, quarter or year zoom. */
function unitStart(day: string, zoom: 'month' | 'quarter' | 'year'): string {
  const [y, m] = ymd(day)
  return zoom === 'month' ? isoOf(y, m, 1) : zoom === 'quarter' ? isoOf(y, m - ((m - 1) % 3), 1) : isoOf(y, 1, 1)
}
function nextUnit(day: string, zoom: 'month' | 'quarter' | 'year'): string {
  const [y, m] = ymd(day)
  return zoom === 'month' ? isoOf(y, m + 1, 1) : zoom === 'quarter' ? isoOf(y, m + 3, 1) : isoOf(y + 1, 1, 1)
}

/**
 * The axis columns around `anchor`: one ISO date per day, the first day of each
 * week (starting on `weekStart`, 0 = Sunday) at week zoom, or the first day of each
 * month, quarter or year at those zooms (columns of unequal width).
 */
export function axis(anchor: string, zoom: Zoom, weekStart = 1): { columns: string[]; from: string; to: string; pxPerDay: number } {
  const [before, after] = WINDOW[zoom]
  let from = addDaysISO(anchor, -before)
  let to = addDaysISO(anchor, after)
  const columns: string[] = []
  if (zoom === 'day' || zoom === 'week') {
    if (zoom === 'week') {
      const [y, m, d] = ymd(from)
      from = addDaysISO(from, -((new Date(y, m - 1, d).getDay() - weekStart + 7) % 7))
    }
    const step = zoom === 'week' ? 7 : 1
    for (let c = from; c <= to; c = addDaysISO(c, step)) columns.push(c)
  } else {
    from = unitStart(from, zoom)
    for (let c = from; c <= to; c = nextUnit(c, zoom)) columns.push(c)
    to = addDaysISO(nextUnit(columns[columns.length - 1], zoom), -1)
  }
  return { columns, from, to, pxPerDay: PX_PER_DAY[zoom] }
}

/**
 * The day a drag lands on at each zoom (timeline-scales): the day itself at Days and
 * Weeks, the nearest start of a week at Months and Quarters, the nearest 1st or 15th
 * of a month at Year.
 */
export function snapDay(day: string, zoom: Zoom, weekStart = 1): string {
  if (zoom === 'day' || zoom === 'week') return day
  if (zoom === 'year') {
    const [y, m] = ymd(day)
    const candidates = [isoOf(y, m, 1), isoOf(y, m, 15), isoOf(y, m + 1, 1)]
    return candidates.reduce((best, c) => (Math.abs(daysBetweenISO(day, c)) < Math.abs(daysBetweenISO(day, best)) ? c : best))
  }
  const [y, m, d] = ymd(day)
  const back = (new Date(y, m - 1, d).getDay() - weekStart + 7) % 7
  return back <= 3 ? addDaysISO(day, -back) : addDaysISO(day, 7 - back)
}

/** Offset in days of `iso` from the axis start (may be negative or past the end). */
export function dayOffset(from: string, iso: string): number {
  return daysBetweenISO(from, iso)
}

/**
 * The patch that moves a task's dates by `days`: start, due and deadline, each only
 * when present. The due keeps its time and zone (dueFromView on the viewed date).
 */
export function shiftDates(task: Dated, days: number, zone?: string): Partial<Pick<Task, 'due' | 'start' | 'deadline'>> {
  const patch: Partial<Pick<Task, 'due' | 'start' | 'deadline'>> = {}
  if (!days) return patch
  if (task.start && task.start !== 'someday') patch.start = addDaysISO(task.start, days)
  if (task.due) {
    const view = localDueOf(task.due, zone)
    patch.due = dueFromView(task.due, { ...view, date: addDaysISO(view.date, days) }, zone)
  }
  if (task.deadline) patch.deadline = addDaysISO(task.deadline, days)
  return patch
}

/**
 * Dependency arrows among the rows: one per open row blocked by another open row
 * of the same list. Blockers outside the rows, completed or deleted are left out.
 */
export function edges(rows: readonly Pick<Task, 'id' | 'blocked_by' | 'completed_at' | 'deleted_at'>[]): { from: string; to: string }[] {
  const open = new Map(rows.filter((r) => !r.completed_at && !r.deleted_at).map((r) => [r.id, r]))
  const out: { from: string; to: string }[] = []
  for (const r of open.values()) {
    for (const id of r.blocked_by ?? []) if (id !== r.id && open.has(id)) out.push({ from: id, to: r.id })
  }
  return out
}

/** How far into a bar a finger still takes its end (phone-timeline D2): WCAG 2.2's target size. */
export const TOUCH_END_PX = 24

/**
 * The part of a bar a finger pressed `x` pixels from its left edge: an end within
 * TOUCH_END_PX of it, and never more than a third of the bar, so the middle of a
 * short bar still moves it. An end that cannot be dragged (the bar runs past the
 * axis there) belongs to the middle.
 */
export function touchGrab(x: number, barWidth: number, ends: { start: boolean; end: boolean } = { start: true, end: true }): 'start' | 'move' | 'end' {
  const zone = Math.min(TOUCH_END_PX, barWidth / 3)
  if (ends.end && x >= barWidth - zone) return 'end'
  if (ends.start && x < zone) return 'start'
  return 'move'
}
