// The Calendar destination remembers Day, Week, Month, Quarter or Plan per device (OpenSpec
// changes ux-overhaul, month-and-timeline-views, planner-view and
// quarter-view-and-plan-spans): `/calendar`, the sidebar item and the
// Day | Week | Month | Quarter | Plan control all go through this. A device that
// last used the Year range (removed in fewer-destinations D6) opens Month.
// Month's "Months shown" (year-view D1) is a device choice beside it, never synced.
import { createStoredValue, readEnum, writeString } from './deviceStorage'

export type CalendarMode = 'day' | 'week' | 'days' | 'month' | 'quarter' | 'plan'

const KEY = 'ot.calendar.mode'

export function readCalendarMode(): CalendarMode {
  const mode = readEnum<CalendarMode | 'year'>(KEY, ['day', 'week', 'days', 'month', 'quarter', 'plan', 'year'], 'day')
  return mode === 'year' ? 'month' : mode
}

export function rememberCalendarMode(mode: CalendarMode): void {
  writeString(KEY, mode) // private mode or blocked storage: the choice lasts for this page only
}

export type MonthsShown = 1 | 2 | 3 | 6
export const MONTHS_SHOWN: readonly MonthsShown[] = [1, 2, 3, 6]

/** The value stored under `ot.calendar.months`, 1 for anything else. */
export function parseMonthsShown(raw: string | null): MonthsShown {
  const n = Number(raw)
  return (MONTHS_SHOWN as readonly number[]).includes(n) ? (n as MonthsShown) : 1
}

/** The months Month stacks on this device, read from storage on each use (other tabs follow); blocked storage shows one. */
export const monthsShown = createStoredValue<MonthsShown>('ot.calendar.months', {
  parse: parseMonthsShown,
  serialize: (n) => (n === 1 ? null : String(n)),
}, { crossTab: true })

/** Days's columns (fork: calendar-n-days): 2 to 7 consecutive days from the anchor, 3 by default. */
export const DAYS_SHOWN: readonly number[] = [2, 3, 4, 5, 6, 7]

/** The value stored under `ot.calendar.days`, 3 for anything else. */
export function parseDaysShown(raw: string | null): number {
  const n = Number(raw)
  return DAYS_SHOWN.includes(n) ? n : 3
}

/** The days Days shows on this device, read from storage on each use (other tabs follow); never synced. */
export const daysShown = createStoredValue<number>('ot.calendar.days', {
  parse: parseDaysShown,
  serialize: (n) => (n === 3 ? null : String(n)),
}, { crossTab: true })

/** The narrowest a Days column gets (rem): a wider grid scrolls sideways (fork: calendar-n-days). */
export const DAYS_COLUMN_REM = 4.5

/**
 * The grid's width: Week's seven columns keep 56 rem, Days' columns at least DAYS_COLUMN_REM each; the rest fill the view.
 * With `drawn` periods side by side (calendar-scroll-days: the days before and after), the grid is that many period
 * widths, the 3 rem hour gutter counted once.
 */
export function gridWidth(mode: CalendarMode, columns: number, drawn = 1): string | undefined {
  const period = columns === 7 && (mode === 'week' || mode === 'days') ? 'max(100%, 56rem)'
    : mode === 'days' ? `max(100%, ${columns * DAYS_COLUMN_REM + 3}rem)` : drawn > 1 ? '100%' : undefined
  if (!period || drawn === 1) return period
  return `calc(${drawn} * (${period} - 3rem) + 3rem)`
}
