// The Stats tab of the Goals space (OpenSpec change stats, D4): one row per stat in
// the owner's order with its level, band, change over the period and a sparkline.
// A row opens the stat's page.
import { useState } from 'react'
import { StatRadar } from './StatRadar'
import { createStoredValue, jsonCodec } from '../../lib/deviceStorage'
import { BreakdownLine, scoreText } from './StatParts'
import type { EffectSources } from './StatEffectsEditor'
import { currentLocale, t } from '../../lib/i18n'
import { openHelp } from '../../lib/helpRequest'
import type { Band } from '../../lib/statLevel'
import { byStatScore } from '../../lib/statViews'
import { Button, CatalogueIcon, EmptyState, hueFor, Icon } from '../../ui'
import { navigate } from '../router'
import { periodName, Sparkline } from './MeasuresTab'
import type { StatView } from './useStatsModel'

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

/** "+4", "−0.6", to tenths like the breakdown under it (stat-no-other); null when it rounds to nothing. */
export function changeText(change: number): string | null {
  const r = Math.round(change * 10) / 10
  return r === 0 ? null : `${r > 0 ? '+' : '−'}${new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 1 }).format(Math.abs(r))}`
}

/** A radar point's card: the stat, its score, its band and its change over the period. */
function RadarTip({ view: { stat, summary: s }, weeks }: { view: StatView; weeks: number }) {
  const change = changeText(s.change)
  return (
    <span className="flex flex-col gap-0.5">
      <span className="flex items-baseline gap-2"><span className="min-w-0 break-words font-medium text-strong">{stat.title}</span><span className="shrink-0 tabular-nums text-strong">{scoreText(s.level)}</span></span>
      <span className="flex flex-wrap items-baseline gap-x-2 text-muted">
        {s.band ? bandName(s.band) : t('No reading')}
        {change && <span className={`tabular-nums ${s.change > 0 ? 'text-success' : 'text-danger'}`}>{t('{change} over {period}', { change, period: periodName(weeks) })}</span>}
      </span>
    </span>
  )
}

export function StatMark({ stat, className = '' }: { stat: StatView['stat']; className?: string }) {
  const hue = stat.color ? hueFor(stat.color) : undefined
  return (
    <span className={`flex w-5 shrink-0 justify-center ${hue ? 'text-hue-solid' : 'text-muted'} ${className}`} data-hue={hue}>
      <CatalogueIcon name={stat.icon} fallback={<Icon name="signal-high" size="sm" />} />
    </span>
  )
}

const ticks = createStoredValue('ot.stats-over-time', jsonCodec<string[]>([], (v) => Array.isArray(v) && v.every((id) => typeof id === 'string') ? v : null))

function OverTime({ stats, weeks }: { stats: StatView[]; weeks: number }) {
  const days = weeks * 7
  const lines = stats.map(({ stat, levels }, i) => ({
    stat, values: levels.slice(-days), hue: stat.color ? hueFor(stat.color) : ['blue','violet','orange','teal'][i % 4],
  }))
  const max = lines.reduce((m,l) => l.values.reduce((n,v) => Math.max(n,Math.ceil(v.level/10)*10),m),100)
  const y = (v: number) => 100 - 100*v/max
  return <section className="surface-card mb-4 p-4" data-over-time>
    <h2 className="text-body font-medium text-default">{t('Over time')}</h2>
    <div className="my-3 flex gap-2 text-meta text-muted">
      <div className="flex flex-col justify-between"><span>{max}</span><span>0</span></div>
      <svg className="h-36 min-w-0 flex-1 overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={periodName(weeks)}>
        {[40,80].map((v) => <rect key={v} width="100" y={y(v)} height={2000/max} className="fill-(--ot-border-soft)" fillOpacity="0.5" />)}
        {lines.map(({stat,values,hue}) => {
          const points = values.map((v,i) => [100*(days-values.length+i)/(days-1),y(v.level)].join(','))
          return <polyline key={stat.id} data-stat-line={stat.id} data-hue={hue} points={points.length === 1 ? points[0]+' '+points[0] : points.join(' ')}
            fill="none" className="text-hue-solid stroke-current" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        })}
      </svg>
    </div>
    <ul className="flex flex-wrap gap-3 text-meta text-default">{lines.map(({stat,hue,values}) =>
      <li key={stat.id}><span data-hue={hue} className="inline-block size-2 rounded-full bg-hue-solid" /> {stat.title} {values.length ? whole(values.at(-1)!.level) : t('No reading')}</li>)}</ul>
  </section>
}

const toggles = createStoredValue('ot.stats-toggles', jsonCodec<string[]>([], (v) =>
  Array.isArray(v) && v.every((id) => typeof id === 'string') ? v : null))

function hierarchy(stats: readonly StatView[], sortByScore: boolean) {
  const byId = new Map(stats.map((v) => [v.stat.id, v]))
  const children = new Map<string, StatView[]>()
  const members = new Set<string>()
  for (const { stat, effects } of stats) {
    if (stat.kind !== 'composite') continue
    const ids = new Set(effects.map((e) => e.source_id))
    ids.delete(stat.id)
    for (const id of ids) members.add(id)
    children.set(stat.id, [...ids].flatMap((id) => byId.get(id) ?? []))
  }
  const roots = stats.filter((v) => !members.has(v.stat.id))
  // A cycle synced from two devices can leave a component without a root.
  const seen = new Set<string>()
  function visit({ stat }: StatView) {
    if (seen.has(stat.id)) return
    seen.add(stat.id)
    children.get(stat.id)?.forEach(visit)
  }
  roots.forEach(visit)
  for (const v of stats) {
    if (!seen.has(v.stat.id)) {
      roots.push(v)
      visit(v)
    }
  }
  if (sortByScore) {
    // Strictly by score: a composite takes its place among the rest (stat-score-sort).
    roots.sort(byStatScore)
    for (const members of children.values()) members.sort(byStatScore)
  }
  return { roots, children }
}

// Retain working controls for this screen even when device storage refuses a write.
function useChoices(storage: typeof ticks) {
  const [values, setValues] = useState(storage.get)
  function flip(id: string) {
    const next = values.includes(id) ? values.filter((x) => x !== id) : [...values, id]
    setValues(next)
    storage.set(next)
  }
  return { values, flip }
}

interface RowProps {
  view: StatView
  weeks: number
  sources?: EffectSources
  selected: ReturnType<typeof useChoices>
  folds: ReturnType<typeof useChoices>
  childrenById: Map<string, StatView[]>
  path: string[]
}

function StatRow(props: RowProps) {
  const { view, weeks, sources, selected, childrenById, path } = props
  const [open, toggle] = useState(false)
  const { stat, summary: s } = view
  const change = changeText(s.change)
  const nested = childrenById.get(stat.id)?.filter((v) => !path.includes(v.stat.id))
  // Auto-open only roots. Shared subtrees expand independently on demand.
  const key = JSON.stringify([...path, stat.id])
  const toggled = props.folds.values.includes(key)
  const expanded = path.length === 0 ? !toggled : toggled
  return (
    <li data-stat-row={stat.id} className={path.length ? "border-s border-soft" : "surface-card"}>
      {/* One line at every width: on a phone the chart is narrower and the arrow after the name goes, so a deep member keeps its name (stats-phone-rows). */}
      <div className="flex items-center">
      <label className="flex h-11 w-11 shrink-0 items-center justify-center">
        <input type="checkbox" data-stat-tick={stat.id} aria-label={t('Chart {name}', { name: stat.title })} checked={selected.values.includes(stat.id)}
          onChange={() => selected.flip(stat.id)} />
      </label>
      {/* A composite's fold stands where a stat's mark does, so every row's name starts in one place and none keeps an empty column. */}
      {!!nested?.length && <button type="button" className="-ms-1.5 flex size-8 shrink-0 items-center justify-center rounded-control text-muted hover:bg-hover hover:text-strong pointer-coarse:ms-0 pointer-coarse:size-11"
        aria-label={t('Members of {name}', { name: stat.title })} aria-expanded={expanded} data-fold-stat={stat.id}
        onClick={() => props.folds.flip(key)}>
        <Icon name={expanded ? 'chevron-down' : 'chevron-right'} className="rtl:-scale-x-100" size="sm" />
      </button>}
      <button type="button" onClick={() => navigate({ view: 'goals', tab: 'stats', stat: stat.id })}
        className={`flex min-w-0 flex-1 items-center gap-2 py-3 text-start transition-colors hover:bg-hover ${nested?.length ? 'ps-0.5 pointer-coarse:ps-0' : ''}`}>
        {/* Every row keeps its mark, so names line up. On touch the fold is a whole 44 px slot of its own, so the mark's slot widens to match (PR 190 review). */}
        {!nested?.length && <StatMark stat={stat} className="pointer-coarse:w-9" />}
        {/* On a phone the band and change sit under the name and wrap there, never into the score. */}
        <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-3">
          <span className="min-w-0 text-body font-medium text-default line-clamp-2 break-words sm:flex-1 sm:truncate">{stat.title}</span>
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-meta sm:shrink-0 sm:flex-nowrap" data-stat-meta>
            <span className="text-muted" data-stat-band={s.band}>{s.band ? bandName(s.band) : t('No reading')}</span>
            {change && (
              <span className={`tabular-nums ${s.change > 0 ? 'text-success' : 'text-danger'}`} data-stat-change>
                {change}<span className="sr-only">{' '}{t('over {period}', { period: periodName(weeks) })}</span>
              </span>
            )}
          </span>
        </span>
        {/* The whole name opens the stat: on a phone the arrow's room goes to the name. */}
        <Icon name="chevron-right" size="sm" className="shrink-0 text-faint max-sm:hidden rtl:-scale-x-100" />
      </button>
      {/* The score and chart stay together, ending at this level's inset (stats-member-indent); on a phone the chart is narrower. */}
      <span className={`ms-2 flex shrink-0 items-center ${sources && view.breakdown ? '' : 'pe-3'}`} data-stat-trail>
        <span className="w-8 text-end text-body font-medium tabular-nums text-strong sm:w-10" data-stat-level>{s.level === null ? '—' : whole(s.level)}</span>
        {sources && view.breakdown && <button type="button" className="flex min-h-11 items-center gap-1 ps-1 pe-2 text-muted sm:px-2" aria-expanded={open}
          aria-label={t('What moved {name}', { name: stat.title })} onClick={() => toggle(!open)}>
          {/* On a phone the chart alone is the button: its chevron's room goes to the name. */}
          <Sparkline values={s.spark} className="w-12 sm:w-16" /><Icon name="chevron-down" size="sm" className="max-sm:hidden" />
        </button>}
      </span>
      </div>
      {open && sources && <div className="px-4"><BreakdownLine expanded view={view} sources={sources} /></div>}
      {/* Members sit in from the start, under their composite; their band, change, score and chart keep the column of every row's. */}
      {expanded && !!nested?.length && <ul className={path.length < 3 ? 'ms-2 sm:ms-6' : ''} data-stat-members={stat.id}>
        {nested.map((child) => <StatRow {...props} key={child.stat.id} view={child} path={[...path, stat.id]} />)}
      </ul>}
    </li>
  )
}

export function StatsTab({ stats, weeks, onNew, sources, sortByScore = false }: { sources?: EffectSources; stats: readonly StatView[]; weeks: number; onNew: () => void; sortByScore?: boolean }) {
  const selected = useChoices(ticks)
  const folds = useChoices(toggles)
  const chart = stats.filter((v) => selected.values.includes(v.stat.id))
  if (stats.length === 0) {
    return (
      <EmptyState title={t('Score an area of life that your actions move, such as nutrition or focus.')}
        control={(
          <div className="flex gap-2">
            <Button size="sm" variant="primary" onClick={onNew}>{t('New stat')}</Button>
            <Button size="sm" variant="ghost" onClick={(e) => openHelp('goals/stats', e.currentTarget)}>{t('How stats work')}</Button>
          </div>
        )} />
    )
  }
  const { roots, children } = hierarchy(stats, sortByScore)
  return <>
    {/* Every core stat at a glance (stat-radar). */}
    <StatRadar views={roots} label={t('Core stats at a glance')} tip={(v) => <RadarTip view={v} weeks={weeks} />} />
    {chart.length > 0 && <OverTime stats={chart} weeks={weeks} />}
    <h2 className="mb-2 text-body font-medium text-default">{t('Core stats')}</h2>
    <ul className="space-y-2" data-stats-list>
      {roots.map((v) => <StatRow folds={folds} selected={selected} sources={sources} key={v.stat.id} view={v} weeks={weeks}
        childrenById={children} path={[]} />)}
    </ul>
  </>
}
