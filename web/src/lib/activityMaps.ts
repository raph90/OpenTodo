import { heatmapStart, type HeatCell } from './dashboard'
import { addDaysISO } from './dates'

export function activityMaps(today: string, weekStart: number, totals: ReadonlyMap<string, number>) {
  const start = heatmapStart(today, weekStart)
  const first = `${today.slice(0, 7)}-01`
  let peak = 0
  for (const [date, amount] of totals) {
    if (date >= start && date <= today) peak = Math.max(peak, amount)
  }
  // Unlike completion counts, amounts can be fractions of a unit.
  const year = Array.from({ length: 53 }, (_, week) =>
    Array.from({ length: 7 }, (_, day): HeatCell | null => {
      const date = addDaysISO(start, week * 7 + day)
      if (date > today) return null
      const count = totals.get(date) ?? 0
      return { date, count, level: count > 0 ? Math.ceil(count / peak * 4) : 0 }
    }))
  const month = year.filter(week => week.some(d => d && d.date >= first))
    .map(week => week.map(d => d && d.date >= first ? d : null))
  return { month, year }
}
