// Change over time (fork: habit-goal-trends): a green up arrow or a red down arrow with the
// change in points, "↑ 35% on last week". Nothing to compare with draws nothing.
import { t } from '../lib/i18n'
import type { Trend, Trends } from '../lib/trends'
import { Icon, Tooltip } from '../ui'

type Span = 'week' | 'month'

const points = (delta: number) => Math.round(Math.abs(delta) * 100)

/** "Up 35 points on last week": the whole change, for a screen reader and a tooltip. */
function trendName(delta: number, span: Span): string {
  const n = points(delta)
  if (n === 0) return span === 'week' ? t('Same as last week') : t('Same as last month')
  if (delta > 0) return span === 'week' ? t('Up {n} points on last week', { n }) : t('Up {n} points on last month', { n })
  return span === 'week' ? t('Down {n} points on last week', { n }) : t('Down {n} points on last month', { n })
}

/** One change: the arrow and the points, and with `label` the span it compares ("on last week"). */
export function TrendChange({ trend, span, label = false }: { trend: Trend; span: Span; label?: boolean }) {
  if (trend.delta === null) return null
  const n = points(trend.delta)
  const up = trend.delta > 0 && n > 0
  const down = trend.delta < 0 && n > 0
  const name = trendName(trend.delta, span)
  const mark = (
    <span className={`inline-flex shrink-0 items-center gap-0.5 text-meta tabular-nums ${up ? 'text-success' : down ? 'text-danger' : 'text-muted'}`}
      data-trend={up ? 'up' : down ? 'down' : 'flat'} data-trend-span={span}>
      {(up || down) && <Icon name={up ? 'arrow-up' : 'arrow-down'} size="xs" />}
      <span aria-hidden="true">{up || down ? `${n}%` : '–'}</span>
      {label && <span aria-hidden="true" className="ms-1 text-muted">{span === 'week' ? t('on last week') : t('on last month')}</span>}
      <span className="sr-only">{name}</span>
    </span>
  )
  // Without its span written out, the whole change shows on hover.
  return label ? mark : <Tooltip label={name}>{mark}</Tooltip>
}

/** A page's pair: this week's change and this month's, each with its span. */
export function TrendPair({ trends }: { trends: Trends }) {
  if (trends.week.delta === null && trends.month.delta === null) return null
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-0.5" data-trends>
      <TrendChange trend={trends.week} span="week" label />
      <TrendChange trend={trends.month} span="month" label />
    </span>
  )
}
