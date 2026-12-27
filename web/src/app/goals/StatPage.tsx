// A stat's page (OpenSpec change stats, D4): its level, band and change over the
// period, a chart with the bands behind, what moves it, and what moved it by day.
import { useState } from 'react'
import { StatRadar } from './StatRadar'
import { addDaysISO, formatShort } from '../../lib/dates'
import { statChart } from '../../lib/goalChart'
import { currentLocale, t } from '../../lib/i18n'
import { deleteStat } from '../../lib/statActions'
import type { Effect } from '../../lib/types'
import { bandBounds } from '../../lib/statLevel'
import { Button, Dialog, EmptyState, MenuItem, PageBody, PageHeader } from '../../ui'
import { PinToTodayItem } from '../today/TodayPins'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { navigate } from '../router'
import { GoalChart } from './GoalChart'
import { periodName } from './MeasuresTab'
import { StatEffectsEditor, sourceName, type EffectSources } from './StatEffectsEditor'
import { StatBreakdown, StatPeriodControl, useStatPeriod } from './StatBreakdown'
import { Members, Reading, ReadingHistory, scoreText } from './StatParts'
import { StatForm } from './StatForm'
import { StatSetLevel } from './StatSetLevel'
import { bandName, changeText, StatMark } from './StatsTab'
import type { useGoalsModel } from './useGoalsModel'
import type { StatView } from './useStatsModel'

const signed = (v: number) => `${v < 0 ? '−' : '+'}${new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 1 }).format(Math.abs(v))}`

export function StatPage({ id, today, weeks, model, stats }: {
  id: string
  today: string
  weeks: number
  model: ReturnType<typeof useGoalsModel>
  stats: readonly StatView[]
}) {
  const view = stats.find((v) => v.stat.id === id)
  const back = { label: t('Stats'), onClick: () => navigate({ view: 'goals', tab: 'stats' }) }

  if (!view) {
    return (
      <PageBody width="form" data-stat-missing>
        <PageHeader title={t('Stat')} back={back} />
        <EmptyState title={t('Stat not found')} control={<Button size="sm" variant="secondary" onClick={back.onClick}>{t('Back to Stats')}</Button>} />
      </PageBody>
    )
  }

  const sources: EffectSources = { tasks: model.ctx.allTasks ?? model.ctx.tasks, projects: model.ctx.projects, labels: model.ctx.labels, measures: model.measures, goals: model.goals, stats: stats.map((v) => v.stat) }
  return <StatDetail view={view} stats={stats} sources={sources} effects={model.effects} weeks={weeks} today={today} back={back} />
}

/** A stat's page from its worked-out view: what the route shows and the stories draw. */
export function StatDetail({ view, stats, sources, effects: allEffects, weeks, today, back }: {
  view: StatView
  stats: readonly StatView[]
  sources: EffectSources
  /** Every effect: a day's part names its effect even after it is removed. */
  effects: readonly Effect[]
  weeks: number
  today: string
  back: { label: string; onClick: () => void }
}) {
  const [editing, setEditing] = useState(false)
  const [effectsTrigger, setEffectsTrigger] = useState<HTMLButtonElement | null>(null)
  const [setting, setSetting] = useState<{ trigger: HTMLElement | null } | null>(null)
  const { stat, summary: s, levels } = view
  const id = stat.id
  // A one-off's effect happened once: the breakdown shows it, the rules that move the stat do not (fork change activity-one-off).
  const oneOff = new Set(sources.tasks.filter((x) => x.habit_one_off).map((x) => x.id))
  const effects = allEffects.filter((e) => !e.deleted_at && e.target_kind === 'stat' && e.target_id === stat.id && !(e.source_kind === 'activity' && oneOff.has(e.source_id)))
  const byId = new Map(allEffects.map((e) => [e.id, e]))
  // One period for the chart, the breakdown and a composite's members (stat-page-periods).
  const period = useStatPeriod(view, stats, allEffects, today)
  const { unit, range } = period
  // A day reads in the week up to it: one day alone is one point.
  const window = unit === 'day' ? { start: addDaysISO(range.start, -6), end: range.end } : range
  const chart = statChart(levels.map((l) => ({ date: l.date, value: l.level })), today, weeks * 7, bandBounds(stat), window)
  const change = changeText(s.change)
  // Levels set by hand over the period (fork change stat-set-one-offs), newest first, after the days' actions.
  const sets = levels.filter((l) => l.set !== undefined && Math.round(l.set) !== 0 && l.date >= addDaysISO(today, -7 * weeks + 1)).reverse()

  function closeEffects() {
    // Escape can unmount the input before its blur handler saves the edit.
    const field = document.activeElement
    if (field instanceof HTMLInputElement && field.hasAttribute('data-effect-amount')) field.blur()
    setEffectsTrigger(null)
  }

  return (
    <PageBody width="wide" data-stat-page={id}>
      <PageHeader title={stat.title} back={back} help="goals/stats" leading={<StatMark stat={stat} />}
        meta={(
          <span className="tabular-nums" data-stat-facts>
            <span className="font-medium text-strong" data-stat-level>{scoreText(s.level)}</span>
            {s.band && <>{' · '}<span data-stat-band={s.band}>{bandName(s.band)}</span></>}
            {change && <>{' · '}<span className={s.change > 0 ? 'text-success' : 'text-danger'}>{t('{change} over {period}', { change, period: periodName(weeks) })}</span></>}
          </span>
        )}
        overflow={(
          <>
            <MenuItem label={t('Edit')} icon="pencil" onSelect={() => setEditing(true)} data-stat-edit />
            <PinToTodayItem kind="stat" id={stat.id} />
            {stat.kind === 'effort' && <MenuItem label={t('Set level…')} icon="sliders-horizontal" onSelect={() => setSetting({ trigger: document.activeElement as HTMLElement | null })} data-stat-set />}
            <MenuItem label={t('Delete')} icon="trash-2" danger onSelect={() => act(deleteStat(stat).then((undo) => {
              showUndoToast(t('Deleted {title}', { title: stat.title }), undo)
              back.onClick()
            }))} />
          </>
        )} />

      {setting && <StatSetLevel statId={id} level={s.level ?? 50} today={today} trigger={setting.trigger} onClose={() => setSetting(null)} />}
      <Reading view={view} sources={sources} today={today} />
      {levels.length > 0 && <StatPeriodControl period={period} first={levels[0]?.date ?? today} today={today} />}
      {levels.length > 0 && <section className="surface-card mb-6 p-4 sm:p-5" aria-label={t('Chart')}>
        {/* A new period is a new chart: its keyboard cursor starts on the period's last point. */}
        <GoalChart key={`${window.start}/${window.end}`} chart={chart} />
      </section>}
      {/* A composite's parts at a glance (stat-radar): the Made of links, a part without a reading at the centre. */}
      {stat.kind === 'composite' && <StatRadar views={view.effects.map((e) => stats.find((v) => v.stat.id === e.source_id)).filter((v) => !!v)} label={t('Parts at a glance')} />}
      {/* A composite reads through its members' changes, not a breakdown of theirs. */}
      {stat.kind === 'composite'
        ? <Members view={view} stats={stats} sources={sources} effects={allEffects} period={period} today={today} />
        : <StatBreakdown view={view} stats={stats} effects={allEffects} sources={sources} today={today} period={period} />}
      {stat.kind === 'effort' && (
        <div className="mb-6">
          <Button variant="secondary" aria-haspopup="dialog" onClick={(e) => setEffectsTrigger(e.currentTarget)}>{t('Effects')}</Button>
          {effectsTrigger && (
            <Dialog title={t('Effects')} size="lg" placement="sheet" trigger={effectsTrigger} onClose={closeEffects}>
              <StatEffectsEditor statId={id} effects={effects} sources={sources} />
            </Dialog>
          )}
        </div>
      )}
      {view.measured?.read === 'estimate' && <section className="mb-6" aria-labelledby="stat-effects">
        <h2 id="stat-effects" className="mb-2 text-meta font-medium text-muted">{t('Held by')}</h2>
        <StatEffectsEditor statId={id} effects={view.effects} holding sources={sources} />
      </section>}
      <ReadingHistory view={view} sources={sources} />

      {stat.kind === 'effort' && (s.moved.length > 0 || sets.length > 0 || Math.round(s.drift) !== 0) && <section className="mb-6" aria-labelledby="stat-moved">
        <h2 id="stat-moved" className="mb-2 text-meta font-medium text-muted">{t('What moved it')}</h2>
        <ul className="space-y-1" data-stat-moved>
          {s.moved.map((d) => (
            <li key={d.date} className="flex min-h-8 items-baseline gap-3 text-meta" data-stat-day={d.date}>
              <span className="w-24 shrink-0 tabular-nums text-muted">{formatShort(d.date)}</span>
              <span className="min-w-0 flex-1 text-default">
                {d.parts.map((p) => {
                  const e = byId.get(p.effectId)
                  const name = e ? sourceName(e, sources) : t('Deleted')
                  // One part's points stand beside it only when the day has more than one.
                  return `${name}${p.count > 1 ? ` ×${p.count}` : ''}${d.parts.length > 1 ? ` ${signed(p.points)}` : ''}`
                }).join(' · ')}
              </span>
              <span className={`shrink-0 tabular-nums ${d.total >= 0 ? 'text-success' : 'text-danger'}`}>{signed(d.total)}</span>
            </li>
          ))}
          {sets.map((l) => (
            <li key={`set:${l.date}`} className="flex min-h-8 items-baseline gap-3 text-meta" data-stat-set-day={l.date}>
              <span className="w-24 shrink-0 tabular-nums text-muted">{formatShort(l.date)}</span>
              <span className="min-w-0 flex-1 text-default">{t('Set by hand')}</span>
              <span className={`shrink-0 tabular-nums ${l.set! >= 0 ? 'text-success' : 'text-danger'}`}>{signed(l.set!)}</span>
            </li>
          ))}
          {Math.round(s.drift) !== 0 && <li className="flex min-h-8 items-baseline gap-3 text-meta text-muted" data-stat-drift>
            <span className="w-24 shrink-0">{periodName(weeks)}</span>
            <span className="min-w-0 flex-1">{t('Fading towards {baseline}', { baseline: stat.baseline })}</span>
            <span className="shrink-0 tabular-nums">{signed(Math.round(s.drift))}</span>
          </li>}
        </ul>
      </section>}

      {editing && <StatForm sources={sources} stat={stat} onClose={() => setEditing(false)} />}
    </PageBody>
  )
}
