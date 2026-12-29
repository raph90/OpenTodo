// The Goals screen (OpenSpec change goals): lists active goals with progress,
// dates and on-pace status, plus a folded Completed group; /goals/<id> opens GoalPage.
import { type ReactNode, useState } from 'react'
import { createPersistedStore } from '../../lib/deviceStorage'
import { useGoalsEnabled } from '../../lib/goalPrefs'
import { t } from '../../lib/i18n'
import { Button, EmptyState, Icon, IconButton, ListGroupHeader, MenuItem, PageBody, PageHeader, SegmentedControl, useMediaQuery } from '../../ui'
import { navigate, type Route } from '../router'
import { useToday } from '../useViews'
import { goalDates } from './goalDates'
import { GoalTitle } from './GoalTitle'
import { GoalForm } from './GoalForm'
import { GoalPage } from './GoalPage'
import { useGoalsModel } from './useGoalsModel'
import { buildGoalTree, toggleCollapsedGoal, useCollapsedGoals, type GoalNode } from '../../lib/goalTree'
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
import { usePlanScores } from './GoalPlan'
import { PlanTab, usePlanTabPanel } from './PlanTab'
import { useLiveTasks } from '../../lib/liveTasks'
import { goalsTabs, selectGoalsTab, useGoalsTab } from './goalsTabs'

const scoreOrder = createPersistedStore('statScoreOrder', 'ot.stats-score-order', {
  parse: (raw) => raw === 'score', serialize: (on) => on ? 'score' : null,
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

const NO_FOLDS: ReadonlySet<string> = new Set()

export default function GoalsScreen({ id, tab: routeTab, entryTab, measure, stat }: GoalsProps = {}) {
  const on = useGoalsEnabled()
  const today = useToday()
  const tab = useGoalsTab(routeTab ?? entryTab)
  const weeks = storedPeriod.use()
  const sortByScore = scoreOrder.use()
  const phone = !useMediaQuery('(min-width: 48rem)')
  const showStats = on && !measure && (stat || (!id && tab === 'stats'))
  const model = useGoalsModel(today, showStats ? weeks : undefined)
  const [creating, setCreating] = useState<{ tab: typeof tab } | null>(null)
  const liveTasks = useLiveTasks()
  const planPanel = usePlanTabPanel()
  const planScores = usePlanScores(model.goals, model.ctx.allTasks ?? liveTasks ?? [], today)
  const [completedOpen, setCompletedOpen] = useState(false)
  // The sidebar's folds (goals-fold-subgoals): a goal folded in one is folded in the other.
  const folded = useCollapsedGoals() ?? NO_FOLDS
  if (creating && (creating.tab !== tab || id || measure || stat || !on)) setCreating(null)
  const startCreating = () => setCreating({ tab })
  // A save can finish after another form opens, even on the same tab.
  const stopCreating = () => setCreating((current) => current === creating ? null : current)

  // A subgoal is listed inside its goal's item, so the nesting is the list's own (fork: goals-nested-list).
  const tree = buildGoalTree(model.open)
  // Every row keeps the fold's slot once any goal has subgoals, so the titles line up.
  const folds = tree.roots.some((n) => n.children.length > 0)
  const row = ({ item: g, depth, children }: GoalNode): ReactNode => {
    const ev = model.evaluate(g, 'whole')
    const pct = Math.round(ev.progress * 100)
    const open = children.length > 0 && !folded.has(g.id)
    return (
      <li key={g.id} data-goal-row={g.id} data-goal-depth={depth || undefined}>
        {/* A flat row like an Activities row: one line, the fold in its own slot, subgoals indented under it. */}
        <div className="flex items-stretch rounded-control hover:bg-hover">
          {children.length > 0
            ? (
                <button type="button" className="flex w-8 shrink-0 items-center justify-center rounded-control text-muted hover:text-strong pointer-coarse:w-11"
                  aria-label={t('Subgoals of {name}', { name: g.title })} aria-expanded={open} data-fold-goal={g.id} onClick={() => void toggleCollapsedGoal(g.id)}>
                  <Icon name={open ? 'chevron-down' : 'chevron-right'} className="rtl:-scale-x-100" size="sm" />
                </button>
              )
            : folds && <span aria-hidden className="w-8 shrink-0 pointer-coarse:w-11" data-goal-fold-slot />}
          <button type="button" onClick={() => navigate({ view: 'goals', id: g.id })}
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
        </div>
        {open && <ul className={depth < MAX_INDENT ? 'ms-6' : ''} data-subgoals={g.id}>{children.map(row)}</ul>}
      </li>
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
      />

      {model.open.length === 0 && model.completed.length === 0 && (
        <EmptyState
          title={t('Set a dated target')}
          control={<Button size="sm" variant="primary" onClick={startCreating}>{t('New goal')}</Button>}
        />
      )}

      {model.open.length > 0 && (
        <ul className="@container/goals mb-6" data-goals-list>
          {tree.roots.map(row)}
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

      {creating?.tab === tab && <GoalForm stats={model.stats} measures={model.measures} goals={model.goals} habits={model.ctx.allTasks ?? model.ctx.tasks} today={today} onClose={stopCreating} />}
    </PageBody>
  )
}
