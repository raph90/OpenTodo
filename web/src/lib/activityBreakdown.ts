import { addDaysISO } from './dateParts'
import { measuredLevel } from './statLevel'
import type { StatView } from './statViews'

export function activityBreakdown(view: Pick<StatView, 'activityWindow'> & {
  stat: Pick<StatView['stat'], 'window_days' | 'rate_period' | 'zero' | 'hundred'>
}, end: string, today: string) {
  const source = view.activityWindow
  const span = view.stat.window_days ?? 14
  if (!source || !Number.isSafeInteger(span) || span < 1 || span > 3640 || view.stat.zero === view.stat.hundred) return null
  const { amounts, confirmed, unit } = source
  const rows = []
  let count = 0, sum = 0
  const last = end < today ? end : today
  for (let i = 0; i < span; i++) {
    const date = addDaysISO(last, -i)
    const included = confirmed ? confirmed.has(date) : date < today || amounts.has(date)
    const amount = amounts.get(date) ?? 0
    if (included) {
      count++
      sum += amount
    }
    if (included || amount) rows.push({ date, included, amount })
  }
  const weekly = view.stat.rate_period === 'week'
  const rate = count ? sum / count * (weekly ? 7 : 1) : null
  return { rows, unit, count, span, sum, weekly, rate, score: rate === null ? null : measuredLevel(view.stat, rate) }
}
