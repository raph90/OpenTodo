// The Goals screen (OpenSpec change goals): lists active goals with progress,
// dates and on-pace status, plus a folded Completed group; /goals/<id> opens GoalPage.
import { useState } from 'react'
import { createPersistedStore } from '../../lib/deviceStorage'
import { useGoalsEnabled } from '../../lib/goalPrefs'
import { t } from '../../lib/i18n'
import { Button, EmptyState, IconButton, ListGroupHeader, MenuItem, PageBody, PageHeader, SegmentedControl, useMediaQuery } from '../../ui'
import { navigate, type Route } from '../router'
import { useToday } from '../useViews'
import { goalDates } from './goalDates'
import { GoalTitle } from './GoalTitle'
import { GoalForm } from './GoalForm'
import { GoalPage } from './GoalPage'
import { useGoalsModel } from './useGoalsModel'
import { GoalTreeList } from './GoalTreeList'
import type { Goal } from '../../lib/types'
import { goalTrends } from '../../lib/trends'
import { TrendChange } from '../TrendChange'
import { MeasureForm } from './MeasureForm'
import { MeasurePage } from './MeasurePage'
import { MEASURE_PERIODS, MeasuresTab, periodName, storedPeriod } from './MeasuresTab'
import { CategoryMenu } from '../CategoryMenu'
import { StatForm } from './StatForm'
import { StatPage } from './StatPage'
import { StatsTab } from './StatsTab'
import { usePlanScores } from './GoalPlan'
import { PlanTab, usePlanTabPanel } from './PlanTab'
import { useLiveTasks } from '../../lib/liveTasks'
import { goalsTabs, selectGoalsTab, useGoalsTab } from './goalsTabs'

const scoreOrder = createPersistedStore('statScoreOrder', 'ot.stats-score-order', {
  parse: (raw) => raw === 'score', serialize: (on) => on ? 'score' : null,
})

/** Goals by date instead of the manual order, on this device (goal-manual-order). */
const goalDateOrder = createPersistedStore('goalDateOrder', 'ot.goals-date-order', {
  parse: (raw) => raw === 'date', serialize: (on) => on ? 'date' : null,
})

export function GoalsOff() {
  return (
    <PageBody width="form" data-goals-off>
      <PageHeader title={t('Goals and stats')} />
      <EmptyState title={t('Goals is off')}
        control={<Button size="sm" variant="secondary" onClick={() => navigate({ view: 'settings', section: 'features', page: 'all', anchor: 'goals' })}>{t('Manage features')}</Button>} />
    </PageBody>
  )
}

type GoalsProps = Omit<Extract<Route, { view: 'goals' }>, 'view'>

export default function GoalsScreen({ id, tab: routeTab, entryTab, measure, stat }: GoalsProps = {}) {
  const on = useGoalsEnabled()
  const today = useToday()
  const tab = useGoalsTab(routeTab ?? entryTab)
  const weeks = storedPeriod.use()
  const sortByScore = scoreOrder.use()
  const byDate = goalDateOrder.use()
  const phone = !useMediaQuery('(min-width: 48rem)')
  const showStats = on && !measure && (stat || (!id && tab === 'stats'))
  const model = useGoalsModel(today, showStats ? weeks : undefined)
  const [creating, setCreating] = useState<{ tab: typeof tab; parentId?: string } | null>(null)
  const liveTasks = useLiveTasks()
  const planPanel = usePlanTabPanel()
  const planScores = usePlanScores(model.goals, model.ctx.allTasks ?? liveTasks ?? [], today)
  const [completedOpen, setCompletedOpen] = useState(false)
  if (creating && (creating.tab !== tab || id || measure || stat || !on)) setCreating(null)
  const startCreating = () => setCreating({ tab })
  // A save can finish after another form opens, even on the same tab.
  const stopCreating = () => setCreating((current) => current === creating ? null : current)

  const row = (g: Goal) => {
    const ev = model.evaluate(g, 'whole')
    const pct = Math.round(ev.progress * 100)
    return (
      <>
      <button type="button" data-goal-open onClick={() => navigate({ view: 'goals', id: g.id })}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-control px-2 py-2 text-start">
        <span className="min-w-0 flex-1 truncate text-body font-medium text-strong">
          <GoalTitle goal={g} />
          <span className="hidden text-meta font-normal text-muted @min-[36rem]/goals:inline"> · {goalDates(g)}</span>
        </span>
        <span className="hidden shrink-0 text-meta text-muted @min-[30rem]/goals:inline">{ev.onPace ? t('On pace') : t('Behind pace')}</span>
        {planScores.has(g.id) && <span className="hidden shrink-0 text-meta tabular-nums text-muted @min-[30rem]/goals:inline" data-goal-plan-score>{t('Plan {n}%', { n: planScores.get(g.id)! })}</span>}
        <span className="w-10 shrink-0 text-end text-body font-medium tabular-nums text-strong">{pct}%</span>
        <TrendChange trend={goalTrends(g, model.ctx, today).week} span="week" />
      </button>
      <IconButton icon="plus" label={t('Add subgoal to {name}', { name: g.title })} className="ui-reveal touch-target self-center"
        onClick={() => setCreating({ tab, parentId: g.id })} />
      </>
    )
  }

  if (!on) return <GoalsOff />
  if (measure) return <MeasurePage key={measure} id={measure} />
  if (stat) return <StatPage key={stat} id={stat} model={model} stats={model.statViews} today={today} weeks={weeks} />
  if (id) return <GoalPage key={id} id={id} />

  // The tab switch stands in the header's actions, so the chrome keeps its two rows (measures D6).
  const tabs = <SegmentedControl data-page-tabs label={t('Goals and stats')} value={tab} onChange={selectGoalsTab} options={goalsTabs()} />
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
                ? <IconButton icon="plus" label={t('New stat')} onClick={startCreating} className="touch-target" data-new-stat />
                : <Button variant="primary" size="sm" icon="plus" onClick={startCreating} data-new-stat>{t('New stat')}</Button>}
            </div>
          )}
          overflow={<>{periods}<MenuItem label={t('Sort by score')} checked={sortByScore} onSelect={() => scoreOrder.set(!sortByScore)} /></>}
        />
        <StatsTab sources={sources} stats={model.statViews} weeks={weeks} onNew={startCreating} sortByScore={sortByScore} />
        {creating?.tab === tab && <StatForm sources={sources} onClose={stopCreating} />}
      </PageBody>
    )
  }

  if (tab === 'plan') {
    return (
      <PageBody width="wide" data-plan-page>
        <PageHeader title={t('Plan')} help="goals" actions={(
          <div className="flex items-center gap-2">
            {tabs}
            {!phone && <Button size="sm" variant="ghost" aria-pressed={planPanel.open} onClick={planPanel.toggle} data-plan-tab-add>{t('Add to plan')}</Button>}
          </div>
        )} />
        <PlanTab goals={model.goals} tasks={model.ctx.allTasks ?? liveTasks ?? []} today={today} />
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
              <Button variant="primary" size="sm" icon="plus" onClick={startCreating} data-new-measure>{t('New measure')}</Button>
            </div>
          )}
          overflow={<>{periods}<CategoryMenu tab="measures" /></>}
        />
        <MeasuresTab measures={model.measures} goals={model.goals} entries={model.rawEntries} tasks={model.ctx.allTasks ?? model.ctx.tasks}
          habitOpts={model.ctx.habitOpts ?? {}} today={today} weeks={weeks} onNew={startCreating} />
        {creating?.tab === tab && <MeasureForm habits={model.ctx.allTasks ?? model.ctx.tasks} onClose={stopCreating} />}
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
            <Button variant="primary" size="sm" icon="plus" onClick={startCreating} data-new-goal>{t('New goal')}</Button>
          </div>
        )}
        overflow={<MenuItem label={t('Sort by date')} checked={byDate} onSelect={() => goalDateOrder.set(!byDate)} />}
      />

      {model.open.length === 0 && model.completed.length === 0 && (
        <EmptyState
          title={t('Set a dated target')}
          control={<Button size="sm" variant="primary" onClick={startCreating}>{t('New goal')}</Button>}
        />
      )}

      {model.open.length > 0 && (
        <GoalTreeList goals={model.goals} links={model.links} renderGoal={row} byDate={byDate} />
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
            <ul>
              {model.completed.map((g) => (
                <li key={g.id}>
                  <button type="button" onClick={() => navigate({ view: 'goals', id: g.id })} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-control px-2 py-2 text-start text-muted hover:bg-hover">
                    <span className="truncate text-body"><GoalTitle goal={g} /></span>
                    <span className="text-meta">100%</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {creating?.tab === tab && <GoalForm initialParentId={creating.parentId} stats={model.stats} measures={model.measures} goals={model.goals} habits={model.ctx.allTasks ?? model.ctx.tasks} today={today} onClose={stopCreating} />}
    </PageBody>
  )
}
