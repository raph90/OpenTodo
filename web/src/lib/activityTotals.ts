// An activity's totals for the Activities table (activities-table): today, this week, this month,
// and the last weeks for its trend.
import { addDaysISO, daysBetweenISO } from './dates'

export const TREND_WEEKS = 8

export interface ActivityTotals {
  /** Today's amount. */
  d: number
  /** This week's, from `week` (the first day of today's week, in the user's week start). */
  w: number
  /** This month's, from the 1st. */
  m: number
  /** The last TREND_WEEKS weeks, oldest first, each from the user's week start; the last is this week to today. */
  weeks: number[]
}

/** Sums daily totals (date → amount); days after today are left out. */
export function activityTotals(totals: ReadonlyMap<string, number>, today: string, week: string): ActivityTotals {
  const month = `${today.slice(0, 7)}-01`
  let d = 0, w = 0, m = 0
  const weeks = new Array<number>(TREND_WEEKS).fill(0)
  const first = addDaysISO(week, -7 * (TREND_WEEKS - 1))
  for (const [date, n] of totals) {
    if (date > today) continue
    if (date === today) d += n
    if (date >= week) w += n
    if (date >= month) m += n
    if (date >= first) weeks[Math.floor(daysBetweenISO(first, date) / 7)] += n
  }
  return { d, w, m, weeks }
}
