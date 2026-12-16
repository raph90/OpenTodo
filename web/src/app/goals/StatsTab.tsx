// The Stats tab of the Goals space (OpenSpec change stats, D4): one row per stat in
// the owner's order with its level, band, change over the period and a sparkline.
// A row opens the stat's page.
import { currentLocale, t } from '../../lib/i18n'
import { openHelp } from '../../lib/helpRequest'
import type { Band } from '../../lib/statLevel'
import { Button, CatalogueIcon, EmptyState, hueFor, Icon } from '../../ui'
import { navigate } from '../router'
import { periodName, Sparkline } from './MeasuresTab'
import type { useGoalsModel } from './useGoalsModel'
import { useStatsModel, type StatView } from './useStatsModel'

export function bandName(band: Band): string {
  switch (band) {
    case 'very_bad': return t('Very bad')
    case 'bad': return t('Bad')
    case 'ok': return t('OK')
    case 'good': return t('Good')
    default: return t('Excellent')
  }
}

const whole = (v: number) => new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 0 }).format(v)

/** "+4", "−2"; null when it rounds to nothing. */
export function changeText(change: number): string | null {
  const r = Math.round(change)
  return r === 0 ? null : `${r > 0 ? '+' : '−'}${whole(Math.abs(r))}`
}

export function StatMark({ stat }: { stat: StatView['stat'] }) {
  const hue = stat.color ? hueFor(stat.color) : undefined
  return (
    <span className={`flex w-5 shrink-0 justify-center ${hue ? 'text-hue-solid' : 'text-muted'}`} data-hue={hue}>
      <CatalogueIcon name={stat.icon} fallback={<Icon name="signal-high" size="sm" />} />
    </span>
  )
}

function StatRow({ view, weeks }: { view: StatView; weeks: number }) {
  const { stat, summary: s } = view
  const change = changeText(s.change)
  return (
    <li data-stat-row={stat.id}>
      <button type="button" onClick={() => navigate({ view: 'goals', tab: 'stats', stat: stat.id })}
        className="surface-card flex w-full items-center gap-3 px-4 py-3 text-start transition-colors hover:bg-hover">
        <StatMark stat={stat} />
        {/* On a phone the band and change sit under the name, so the name keeps its room. */}
        <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-3">
          <span className="min-w-0 truncate text-body font-medium text-default sm:flex-1">{stat.title}</span>
          <span className="flex shrink-0 items-center gap-2 text-meta">
            <span className="text-muted" data-stat-band={s.band}>{bandName(s.band)}</span>
            {change && (
              <span className={`tabular-nums ${s.change > 0 ? 'text-success' : 'text-danger'}`} data-stat-change>
                {change}<span className="sr-only">{' '}{t('over {period}', { period: periodName(weeks) })}</span>
              </span>
            )}
          </span>
        </span>
        <Sparkline values={s.spark} />
        <span className="w-10 shrink-0 text-end text-body font-medium tabular-nums text-strong" data-stat-level>{whole(s.level)}</span>
        <Icon name="chevron-right" size="sm" className="shrink-0 text-faint rtl:-scale-x-100" />
      </button>
    </li>
  )
}

export function StatsTab({ model, today, weeks, onNew }: { model: ReturnType<typeof useGoalsModel>; today: string; weeks: number; onNew: () => void }) {
  const { stats } = useStatsModel(model, today, weeks)
  if (stats.length === 0) {
    return (
      <EmptyState title={t('Score an area of life that your actions move, such as nutrition or focus.')}
        control={(
          <div className="flex gap-2">
            <Button size="sm" variant="primary" onClick={onNew}>{t('New stat')}</Button>
            <Button size="sm" variant="ghost" onClick={(e) => openHelp('stats', e.currentTarget)}>{t('How stats work')}</Button>
          </div>
        )} />
    )
  }
  return <ul className="space-y-2" data-stats-list>{stats.map((v) => <StatRow key={v.stat.id} view={v} weeks={weeks} />)}</ul>
}
