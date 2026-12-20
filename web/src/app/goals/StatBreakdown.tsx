// What moved a stat over a calendar day, week or month (fork change
// stat-breakdown-periods): one row per source with its points, then the drift and
// the change, stepping back and forth between periods.
import { useMemo, useState } from 'react'
import { formatShort, monthName } from '../../lib/dates'
import { currentLocale, t } from '../../lib/i18n'
import { periodOf, rangeBreakdown, stepPeriod, type PeriodRange, type PeriodUnit } from '../../lib/statPeriod'
import type { Effect } from '../../lib/types'
import { Button, SegmentedControl } from '../../ui'
import { sourceName, type EffectSources } from './StatEffectsEditor'
import { measureInfo } from './StatMeasure'
import type { StatView } from './useStatsModel'

const signed = (n: number) => new Intl.NumberFormat(currentLocale(), { signDisplay: 'exceptZero', maximumFractionDigits: 0 }).format(Math.round(n)).replace('-', '−')
const tone = (n: number) => (Math.round(n) > 0 ? 'text-success' : Math.round(n) < 0 ? 'text-danger' : 'text-muted')

function periodName(unit: PeriodUnit, range: PeriodRange, today: string): string {
  const current = range.start <= today && today <= range.end
  if (unit === 'day') return current ? t('Today') : formatShort(range.start)
  if (unit === 'week') return current ? t('This week') : t('Week of {date}', { date: formatShort(range.start) })
  return current ? t('This month') : monthName(range.start, 'long', range.start.slice(0, 4) !== today.slice(0, 4))
}

export function StatBreakdown({ view, stats, effects, sources, today }: {
  view: StatView
  stats: readonly StatView[]
  /** Every effect: a part names its source even after its effect is removed. */
  effects: readonly Effect[]
  sources: EffectSources
  today: string
}) {
  const [unit, setUnit] = useState<PeriodUnit>('week')
  const views = useMemo(() => new Map(stats.map((v) => [v.stat.id, v])), [stats])
  const byEffect = useMemo(() => new Map(effects.map((e) => [e.id, e])), [effects])
  // A current week with nothing at all, not even fading, opens on the week of the latest points.
  const [range, setRange] = useState(() => {
    const now = periodOf('week', today)
    const shown = rangeBreakdown(view, views, byEffect, now, today)
    if (shown.parts.length || Math.round(shown.drift) || Math.round(shown.change)) return now
    const latest = [...view.parts.keys()].filter((d) => d < now.start).sort().at(-1)
    return latest ? periodOf('week', latest) : now
  })
  const b = rangeBreakdown(view, views, byEffect, range, today)
  const first = view.levels[0]?.date ?? today
  const rows = b.parts.filter((p) => Math.round(p.points)).sort((x, y) => Math.abs(y.points) - Math.abs(x.points)).map((p) => {
    const name = p.kind === 'measure' ? measureInfo(p.source, sources)?.title ?? t('Deleted') : sourceName({ source_kind: p.kind, source_id: p.source }, sources)
    const member = p.stat !== view.stat.id ? sources.stats?.find((s) => s.id === p.stat)?.title : undefined
    return { key: `${p.kind}:${p.source}:${p.stat}`, name, count: p.count, member, points: p.points }
  })
  // A total that repeats the one line above it says nothing.
  const lines = rows.length + (b.other ? 1 : 0) + (Math.round(b.drift) !== 0 ? 1 : 0)
  if (b.other) rows.push({ key: 'other', name: t('Other'), count: 1, member: undefined, points: b.other })

  return (
    <section className="mb-6" aria-labelledby="stat-breakdown" data-stat-period-breakdown={unit}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 id="stat-breakdown" className="me-auto text-meta font-medium text-muted">{t('Breakdown')}</h2>
        <SegmentedControl label={t('Period')} value={unit} onChange={(u) => { setUnit(u); setRange(periodOf(u, range.end < today ? range.end : today)) }}
          options={[{ id: 'day', label: t('Day') }, { id: 'week', label: t('Week') }, { id: 'month', label: t('Month') }]} />
      </div>
      <div className="surface-card p-2 sm:p-3">
        <div className="mb-1 flex items-center gap-1" data-period-step>
          <Button size="sm" variant="ghost" icon="chevron-left" aria-label={t('Previous')} disabled={range.start <= first}
            onClick={() => setRange(stepPeriod(unit, range, -1))} data-period-prev />
          <span className="min-w-24 text-center text-body font-medium text-default" data-period-name>{periodName(unit, range, today)}</span>
          <Button size="sm" variant="ghost" icon="chevron-right" aria-label={t('Next')} disabled={range.end >= today}
            onClick={() => setRange(stepPeriod(unit, range, 1))} data-period-next />
        </div>
        <ul className="divide-y divide-soft text-body">
          {rows.map((r) => (
            <li key={r.key} className="flex min-h-10 items-center gap-3 px-2" data-period-part={r.key}>
              <span className="min-w-0 flex-1 truncate text-default">
                {r.name}{r.count > 1 && <span className="text-muted"> ×{r.count}</span>}
                {r.member && <span className="text-muted"> · {r.member}</span>}
              </span>
              <span className={`shrink-0 tabular-nums ${tone(r.points)}`}>{signed(r.points)}</span>
            </li>
          ))}
          {Math.round(b.drift) !== 0 && (
            <li className="flex min-h-10 items-center gap-3 px-2 text-muted" data-period-drift>
              <span className="min-w-0 flex-1">{t('Fading')}</span>
              <span className="shrink-0 tabular-nums">{signed(b.drift)}</span>
            </li>
          )}
          {lines !== 1 && (
            <li className="flex min-h-10 items-center gap-3 px-2 font-medium" data-period-change>
              <span className="min-w-0 flex-1 text-default">{lines ? t('Change') : t('No change')}</span>
              {Math.round(b.change) !== 0 && <span className={`shrink-0 tabular-nums ${tone(b.change)}`}>{signed(b.change)}</span>}
            </li>
          )}
        </ul>
      </div>
    </section>
  )
}
