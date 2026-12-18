// The Goals screen (OpenSpec change goals): lists active goals with progress,
// dates and on-pace status, plus a folded Completed group; /goals/<id> opens GoalPage.
import { type ReactNode, useState } from 'react'
import { createPersistedStore, createStoredValue } from '../../lib/deviceStorage'
import { useGoalsEnabled } from '../../lib/goalPrefs'
import { t } from '../../lib/i18n'
import { Button, EmptyState, IconButton, ListGroupHeader, MenuItem, PageBody, PageHeader, SegmentedControl, useMediaQuery } from '../../ui'
import { navigate } from '../router'
import { useToday } from '../useViews'
import { goalDates } from './goalDates'
import { GoalTitle } from './GoalTitle'
import { GoalForm } from './GoalForm'
import { GoalPage } from './GoalPage'
import { useGoalsModel } from './useGoalsModel'
import { buildGoalTree, type GoalNode } from '../../lib/goalTree'
import { goalTrends } from '../../lib/trends'
import { TrendChange } from '../TrendChange'
import { MAX_INDENT } from '../TaskRow'
import { MeasureForm } from './MeasureForm'
import { MeasurePage } from './MeasurePage'
import { MEASURE_PERIODS, MeasuresTab, periodName, storedPeriod } from './MeasuresTab'
import { CategoryMenu } from '../CategoryMenu'
import { StatForm } from './StatForm'
import { StatPage } from './StatPage'
import { StatsTab } from './StatsTab'

type GoalsTab = 'goals' | 'measures' | 'stats'
// The tab and the space's period (Measures and Stats) are remembered on the device (measures D6, stats D4).
const storedTab = createStoredValue<GoalsTab>('ot.goals.tab', { parse: (raw) => (raw === 'measures' || raw === 'stats' ? raw : 'goals'), serialize: (v) => v })
const scoreOrder = createPersistedStore('statScoreOrder', 'ot.stats-score-order', {
  parse: (raw) => raw === 'score', serialize: (on) => on ? 'score' : null,
})

export function GoalsOff() {
  return (
    <PageBody width="form" data-goals-off>
      <PageHeader title={t('Goals')} />
      <EmptyState title={t('Goals is off')}
        control={<Button size="sm" variant="secondary" onClick={() => navigate({ view: 'settings', section: 'features', anchor: 'goals' })}>{t('Manage features')}</Button>} />
    </PageBody>
  )
}

export default function GoalsScreen({ id, tab: routeTab, measure, stat }: { id?: string; tab?: 'measures' | 'stats'; measure?: string; stat?: string } = {}) {
  const on = useGoalsEnabled()
  const today = useToday()
  const stored = storedTab.use()
  const weeks = storedPeriod.use()
  const sortByScore = scoreOrder.use()
  const phone = !useMediaQuery('(min-width: 48rem)')
  const tab: GoalsTab = routeTab ?? stored
  const model = useGoalsModel(today, stat || tab === 'stats' ? weeks : undefined)
  const [creating, setCreating] = useState(false)
  const [creatingMeasure, setCreatingMeasure] = useState(false)
  const [creatingStat, setCreatingStat] = useState(false)
  const [completedOpen, setCompletedOpen] = useState(false)

  // A subgoal is listed inside its goal's item, so the nesting is the list's own (fork: goals-nested-list).
  const row = ({ item: g, depth, children }: GoalNode): ReactNode => {
    const ev = model.evaluate(g, 'whole')
    const pct = Math.round(ev.progress * 100)
    return (
      <li key={g.id} data-goal-row={g.id} data-goal-depth={depth || undefined}>
        <button
          type="button"
          onClick={() => navigate({ view: 'goals', id: g.id })}
          className="surface-card flex w-full items-center justify-between gap-4 px-4 py-3 text-start transition-colors hover:bg-hover"
        >
          <div className="min-w-0">
            <span className="block truncate text-body font-medium text-default"><GoalTitle goal={g} /></span>
            <span className="text-meta text-muted">{goalDates(g)}</span>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="text-meta text-muted">{ev.onPace ? t('On pace') : t('Behind pace')}</span>
            <span className="text-body font-medium tabular-nums text-strong">{pct}%</span>
            <TrendChange trend={goalTrends(g, model.ctx, today).week} span="week" />
          </div>
        </button>
        {children.length > 0 && <ul className={`mt-2 space-y-2 ${depth < MAX_INDENT ? 'ms-6' : ''}`}>{children.map(row)}</ul>}
      </li>
    )
  }

  if (!on) return <GoalsOff />
  if (measure) return <MeasurePage key={measure} id={measure} />
  if (stat) return <StatPage key={stat} id={stat} model={model} stats={model.statViews} today={today} weeks={weeks} />
  if (id) return <GoalPage key={id} id={id} />

  const switchTab = (next: GoalsTab) => {
    storedTab.set(next)
    navigate(next === 'goals' ? { view: 'goals' } : { view: 'goals', tab: next })
  }
  // The tab switch stands in the header's actions, so the chrome keeps its two rows (measures D6).
  const tabs = <SegmentedControl label={t('Goals space')} value={tab} onChange={switchTab} options={[{ id: 'goals', label: t('Goals') }, { id: 'measures', label: t('Measures') }, { id: 'stats', label: t('Stats') }]} />
  // Measures and Stats share the period (stats D4).
  const periods = MEASURE_PERIODS.map((w) => (
    <MenuItem key={w} label={t('Change over {period}', { period: periodName(w) })} checked={w === weeks} radio onSelect={() => storedPeriod.set(w)} />
  ))

  if (tab === 'stats') {
    const sources = { tasks: model.ctx.allTasks ?? model.ctx.tasks, projects: model.ctx.projects, labels: model.ctx.labels, measures: model.measures, goals: model.goals, stats: model.statViews.map((v) => v.stat) }
    return (
      <PageBody width="wide" data-stats-page>
        <PageHeader
          title={t('Stats')}
          help="goals/stats"
          actions={(
            <div className="flex items-center gap-2">
              {tabs}
              {phone
                ? <IconButton icon="plus" label={t('New stat')} onClick={() => setCreatingStat(true)} className="touch-target" data-new-stat />
                : <Button variant="primary" size="sm" icon="plus" onClick={() => setCreatingStat(true)} data-new-stat>{t('New stat')}</Button>}
            </div>
          )}
          overflow={<>{periods}<MenuItem label={t('Sort by score')} checked={sortByScore} onSelect={() => scoreOrder.set(!sortByScore)} /></>}
        />
        <StatsTab sources={sources} stats={model.statViews} weeks={weeks} onNew={() => setCreatingStat(true)} sortByScore={sortByScore} />
        {creatingStat && <StatForm sources={sources} onClose={() => setCreatingStat(false)} />}
      </PageBody>
    )
  }

  if (tab === 'measures') {
    return (
      <PageBody width="wide" data-measures-page>
        <PageHeader
          title={t('Measures')}
          help="measures"
          actions={(
            <div className="flex items-center gap-2">
              {tabs}
              <Button variant="primary" size="sm" icon="plus" onClick={() => setCreatingMeasure(true)} data-new-measure>{t('New measure')}</Button>
            </div>
          )}
          overflow={<>{periods}<CategoryMenu tab="measures" /></>}
        />
        <MeasuresTab measures={model.measures} goals={model.goals} entries={model.rawEntries} tasks={model.ctx.allTasks ?? model.ctx.tasks}
          habitOpts={model.ctx.habitOpts ?? {}} today={today} weeks={weeks} onNew={() => setCreatingMeasure(true)} />
        {creatingMeasure && <MeasureForm habits={model.ctx.allTasks ?? model.ctx.tasks} onClose={() => setCreatingMeasure(false)} />}
      </PageBody>
    )
  }

  return (
    <PageBody width="wide" data-goals-page>
      <PageHeader
        title={t('Goals')}
        help="goals"
        actions={(
          <div className="flex items-center gap-2">
            {tabs}
            <Button variant="primary" size="sm" icon="plus" onClick={() => setCreating(true)} data-new-goal>{t('New goal')}</Button>
          </div>
        )}
      />

      {model.open.length === 0 && model.completed.length === 0 && (
        <EmptyState
          title={t('Set a dated target')}
          control={<Button size="sm" variant="primary" onClick={() => setCreating(true)}>{t('New goal')}</Button>}
        />
      )}

      {model.open.length > 0 && (
        <ul className="mb-6 space-y-2" data-goals-list>
          {buildGoalTree(model.open).roots.map(row)}
        </ul>
      )}

      {model.completed.length > 0 && (
        <section aria-label={t('Completed')}>
          <ListGroupHeader
            title={t('Completed')}
            count={model.completed.length}
            collapsed={!completedOpen}
            onToggle={() => setCompletedOpen((v) => !v)}
          />
          {completedOpen && (
            <ul className="space-y-1.5">
              {model.completed.map((g) => (
                <li key={g.id}>
                  <button type="button" onClick={() => navigate({ view: 'goals', id: g.id })} className="flex w-full items-center justify-between rounded-control px-3 py-2 text-start text-muted hover:bg-hover">
                    <span className="truncate text-body"><GoalTitle goal={g} /></span>
                    <span className="text-meta">100%</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {creating && <GoalForm stats={model.stats} measures={model.measures} goals={model.goals} habits={model.ctx.allTasks ?? model.ctx.tasks} today={today} onClose={() => setCreating(false)} />}
    </PageBody>
  )
}
