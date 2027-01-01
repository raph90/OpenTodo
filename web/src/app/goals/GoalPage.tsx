// Per-goal dashboard (OpenSpec change goals): progress, pace, inline SVG chart
// against the target line (GoalChart), weighted item breakdown, metric history + log form,
// sub-goals, and period switcher (week, month, quarter, year, whole goal).
import { useEffect, useState } from 'react'
import { deleteGoal, removeGoalLink, setGoalLink, updateGoal } from '../../lib/goalActions'
import { goalRelationships } from '../../lib/goalRelationships'
import { goalDetail } from '../../lib/goalHistory'
import { goalTrends } from '../../lib/trends'
import { TrendPair } from '../TrendChange'
import { goalChart } from '../../lib/goalChart'
import { composing } from '../../lib/composeKey'
import { averageSettings } from '../../lib/goalAverage'
import { activityGoalValues } from '../../lib/activities'
import { formatMeasure, goalHistory, isHabitNumber, statIdOf } from '../../lib/measures'
import { goalTasks, metricDisplay, subgoalPeriod, type GoalItemScore, type GoalPeriod } from '../../lib/goals'
import { isOpenHabit } from '../../lib/habits'
import { currentLocale, t } from '../../lib/i18n'
import { ActionMenu, Button, CatalogueIcon, EmptyState, Icon, Input, PageBody, PageHeader, SegmentedControl, Select } from '../../ui'
import { act } from '../actionError'
import { currentRoute, navigate } from '../router'
import { useToday } from '../useViews'
import { useLiveTasks } from '../../lib/liveTasks'
import { setTaskSplit } from '../panel'
import { breakdownAction } from './breakdownLinks'
import { GoalPlan } from './GoalPlan'
import { useGoalPlanPanel } from './GoalPlanPanel'
import { GoalCalculation } from './GoalCalculation'
import { GoalTitle } from './GoalTitle'
import { GoalChart } from './GoalChart'
import { goalDates } from './goalDates'
import { GoalForm } from './GoalForm'
import { GoalNote } from './GoalNote'
import { HabitValues } from './HabitValues'
import { MetricHistory } from './MetricHistory'
import { useGoalsModel } from './useGoalsModel'
import { createPersistedStore } from '../../lib/deviceStorage'

/** Whether a goal page's linked items are open, on this device (goal-plan-linked-items D9): open until folded. */
const storedBreakdown = createPersistedStore<boolean>('goalBreakdownOpen', 'ot.goal.breakdown-open', {
  parse: (raw) => raw !== '0', serialize: (v) => (v ? '1' : '0'),
})

const PERIODS: { id: GoalPeriod; label: () => string }[] = [
  { id: 'week', label: () => t('Week') },
  { id: 'month', label: () => t('Month') },
  { id: 'quarter', label: () => t('Quarter') },
  { id: 'year', label: () => t('Year') },
  { id: 'whole', label: () => t('Whole goal') },
]

export function GoalPage({ id }: { id: string }) {
  const today = useToday()
  const model = useGoalsModel(today)
  const goal = model.goals.find((g) => g.id === id)
  const [period, setPeriod] = useState<GoalPeriod>('whole')
  const [editing, setEditing] = useState(false)
  const [describing, setDescribing] = useState(false)
  const [linkKind, setLinkKind] = useState<'habit' | 'task' | 'project' | 'label' | 'goal'>('habit')
  const [linkTarget, setLinkTarget] = useState('')
  const [linkWeight, setLinkWeight] = useState('1')
  const [linking, setLinking] = useState(false)
  const breakdownOpen = storedBreakdown.use()
  const liveTasks = useLiveTasks()
  const planPanel = useGoalPlanPanel(id, goal?.target_date)
  // The Add to plan panel docks beside the page from 1024 px (goal-plans D7).
  const planned = !!goal?.target_date
  useEffect(() => { if (planned) return setTaskSplit(true, undefined, 'panel') }, [planned])

  if (!goal) {
    return (
      <PageBody width="form" data-goal-missing>
        <PageHeader title={t('Goal')} />
        <EmptyState title={t('Goal not found')} control={<Button size="sm" variant="secondary" onClick={() => navigate({ view: 'goals', entryTab: 'goals' })}>{t('Back to Goals')}</Button>} />
      </PageBody>
    )
  }

  const ev = goalDetail(goal, model.ctx, period, today)
  // Change over time on the whole goal, whatever period the chart shows (fork: habit-goal-trends).
  const trends = goalTrends(goal, model.ctx, today)
  const pct = Math.round(ev.progress * 100)
  const overdue = goal.target_date && goal.target_date < today && !ev.onPace
  const expPct = Math.round(ev.expectedPace * 100)
  const graph = model.ctx.relationships ?? goalRelationships(model.goals, model.links)
  const children = graph.children.get(goal.id)
  const subGoals = model.goals.filter((g) => children?.has(g.id))
  const targets = linking && linkKind === 'goal'
    ? model.goals.filter((g) => !children?.get(g.id)?.contributes && !graph.wouldCycle(goal.id, g.id))
    : []
  const validTarget = !!linkTarget && (linkKind !== 'goal' || targets.some((g) => g.id === linkTarget))

  const average = averageSettings(goal)
  const ref = average?.source === 'habit' || average?.source === 'activities' ? null : goal.metric_measure_id
  const statId = statIdOf(ref)
  const metricName = statId
    ? model.stats.find((s) => s.id === statId && !s.deleted_at)?.title ?? t('Stat unavailable')
    : model.measures.find((m) => m.id === ref && !m.deleted_at)?.title
  const entries = goalHistory(goal, model.rawEntries, model.measures)

  const chart = goalChart(goal, model.ctx.entries, ev, today, period)
  // An Average goal shows its value against its target, and Achieving or Behind (goal-average-metric D5).
  const metricItem = ev.items.find((i) => i.kind === 'metric')
  // From activities: today's value against the target, above the Average (activities spec: Average goals from activities).
  const todayFromActivities = average?.source === 'activities'
    ? (activityGoalValues(goal.id, model.effects, model.ctx.allTasks ?? model.ctx.tasks, [...(model.ctx.habitOpts?.tallies ?? [])]).get(today)?.[0] ?? 0)
    : null
  const fromHabit = average?.source === 'habit' ? (model.ctx.allTasks ?? model.ctx.tasks).find((x) => x.id === average.habitId && !x.deleted_at) : undefined

  return (
    <PageBody width="wide" data-goal-page={goal.id}>
      <PageHeader
        title={goal.title}
        leading={goal.icon && <CatalogueIcon name={goal.icon} />}
        meta={goalDates(goal)}
        actions={(
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>{t('Edit')}</Button>
            {goal.target_date && <Button size="sm" variant="ghost" aria-pressed={planPanel.open} onClick={planPanel.toggle} data-goal-plan-action>{t('Plan')}</Button>}
            {/* Two actions in the header (interface budget); the rest in its menu, Delete last. */}
            <ActionMenu label={t('More actions')} title={goal.title} trigger={<Icon name="ellipsis" size="md" />} triggerProps={{ 'data-goal-more': '' } as never} groups={[
              { items: [
                ...(!describing && !(goal.description ?? '').trim() ? [{ id: 'describe', kind: 'action' as const, label: t('Add description'), icon: 'pencil' as const, onSelect: () => setDescribing(true) }] : []),
                { id: 'today-pin', kind: 'action' as const, label: goal.pinned_to_today ? t('Unpin from Today') : t('Pin to Today'), icon: goal.pinned_to_today ? 'pin-off' as const : 'pin' as const, onSelect: () => act(updateGoal(goal.id, { pinned_to_today: !goal.pinned_to_today })) },
                { id: 'done', kind: 'action' as const, label: goal.done_at ? t('Reopen') : t('Mark done'), icon: 'check' as const, onSelect: () => act(updateGoal(goal.id, { done_at: goal.done_at ? 0 : Date.now() })) },
              ] },
              { items: [{ id: 'delete', kind: 'action' as const, label: t('Delete'), icon: 'trash-2' as const, tone: 'danger' as const, onSelect: () => act(deleteGoal(goal.id).then(() => {
                const route = currentRoute()
                if (route.view === 'goals' && route.id === goal.id) navigate({ view: 'goals', entryTab: 'goals' })
              })) }] },
            ]} />
          </div>
        )}
      />

      <GoalNote key={goal.id} goal={goal} editing={describing} onEditingChange={setDescribing} />

      <div className="mb-4">
        <SegmentedControl label={t('Period')} value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ id: p.id, label: p.label() }))} />
      </div>

      <dl className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="surface-card p-3">
          <dt className="flex items-center justify-between text-meta text-muted">
            {t('Progress')}
            <GoalCalculation metricName={metricName} goal={goal} goals={model.goals} evaluation={ev} />
          </dt>
          {average && metricItem?.average ? (
            <>
              <dd className="text-display tabular-nums text-strong" data-goal-progress>{metricItem.average.detail}</dd>
              {todayFromActivities !== null && (
                <span className="block text-meta tabular-nums text-default" data-goal-today>
                  {t('Today {value} / {target}', { value: formatMeasure({ unit: '', format: 'number', places: 0 }, todayFromActivities, currentLocale()), target: metricDisplay(goal, goal.metric_target ?? 0) })}
                </span>
              )}
              <span className="text-meta tabular-nums text-muted">{pct}%</span>
              <TrendPair trends={trends} />
            </>
          ) : <><dd className="text-display tabular-nums text-strong" data-goal-progress>{pct}%</dd><TrendPair trends={trends} /></>}
        </div>
        <div className="surface-card p-3">
          <dt className="text-meta text-muted">{average ? t('Status') : t('Pace')}</dt>
          {average ? (
            <dd className="text-display text-strong" data-goal-pace>{metricItem?.average?.result?.achieving ? t('Achieving') : t('Behind')}</dd>
          ) : (
            <>
              <dd className="text-display text-strong" data-goal-pace>{overdue ? t('Past deadline') : ev.onPace ? t('On pace') : t('Behind pace')}</dd>
              <span className="text-meta text-muted">{t('Expected {n}%', { n: expPct })}</span>
            </>
          )}
        </div>
        <div className="surface-card p-3">
          <dt className="text-meta text-muted">{t('Linked items')}</dt>
          <dd className="text-display tabular-nums text-strong">{ev.items.length}</dd>
        </div>
      </dl>

      <section className="surface-card mb-6 p-4 sm:p-5" aria-label={t('Progress over time')}>
        <h2 className="mb-3 text-body font-semibold text-strong">{average ? t('Average vs target') : t('Progress vs pace')}</h2>
        <GoalChart key={period} chart={chart} />
      </section>

      {/* The linked items above the plan, folding; the fold is kept on the device (goal-plan-linked-items D9). */}
      <section className="mb-6" aria-label={t('Breakdown')} data-goal-breakdown={breakdownOpen ? 'open' : 'folded'}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-meta font-medium text-muted">
            <button type="button" aria-expanded={breakdownOpen} onClick={() => storedBreakdown.set(!breakdownOpen)} data-goal-breakdown-fold
              className="-ms-1 flex items-center gap-1 rounded-control px-1 hover:bg-hover hover:text-default">
              <Icon name={breakdownOpen ? 'chevron-down' : 'chevron-right'} size="sm" className="rtl:-scale-x-100" />
              {t('Breakdown')}
            </button>
          </h2>
          {breakdownOpen && !linking && <Button size="sm" variant="ghost" onClick={() => setLinking(true)} data-goal-link-open>{t('Link…')}</Button>}
        </div>
        {breakdownOpen && ev.items.length > 0 && (
          <ul className="mb-3 space-y-2">
            {ev.items.map((item) => (
              <li key={item.id} className="surface-card flex items-center justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <BreakdownName name={item.kind === 'metric' && metricName ? metricName : item.label} open={breakdownAction(item, goal, average, (id) => model.measures.some((m) => m.id === id && !m.deleted_at))} />
                  {item.kind === 'subgoal' ? (
                    <SubgoalWeight key={`${goal.id}:${item.weight}`} parentId={goal.id} item={item} legacy={!!children?.get(item.id)?.legacy} />
                  ) : (
                    <span className="text-meta text-muted">{item.kind} · {item.detail} · {t('weight {w}', { w: item.weight })}</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-body font-medium tabular-nums text-strong">{Math.round(item.score * 100)}%</span>
                  {item.kind !== 'metric' && (
                    <Button size="sm" variant="ghost" onClick={() => act(item.kind === 'subgoal'
                      ? updateGoal(item.id, { parentEdits: [{ action: 'remove', parentId: goal.id }] })
                      : removeGoalLink(item.id))}>{t('Remove')}</Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {breakdownOpen && linking && <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!validTarget) return
            const wNum = Number(linkWeight) > 0 ? Number(linkWeight) : 1
            act((async () => {
              await setGoalLink(goal.id, linkKind, linkTarget, wNum)
              setLinkTarget('')
              setLinkWeight('1')
              setLinking(false)
            })())
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <Select value={linkKind} onChange={(e) => { setLinkKind(e.target.value as typeof linkKind); setLinkTarget('') }} className="w-28" aria-label={t('Link type')}>
            <option value="habit">{t('Habit')}</option>
            <option value="task">{t('Task')}</option>
            <option value="project">{t('Project')}</option>
            <option value="label">{t('Label')}</option>
            <option value="goal">{t('Goal')}</option>
          </Select>
          <Select value={validTarget ? linkTarget : ''} onChange={(e) => {
            setLinkTarget(e.target.value)
            if (linkKind === 'goal') setLinkWeight(String(children?.get(e.target.value)?.weight ?? 1))
          }} className="w-52" aria-label={t('Target')}>
            <option value="">{t('Choose…')}</option>
            {linkKind === 'habit' && model.ctx.tasks.filter((x) => isOpenHabit(x) && !x.deleted_at).map((h) => <option key={h.id} value={h.id}>{h.title}</option>)}
            {linkKind === 'task' && [...goalTasks(model.ctx.tasks).values()].map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            {linkKind === 'project' && model.ctx.projects.filter((p) => !p.deleted_at).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            {linkKind === 'label' && model.ctx.labels.filter((l) => !l.deleted_at).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            {targets.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </Select>
          <Input type="number" min={1} step={1} value={linkWeight} onChange={(e) => setLinkWeight(e.target.value)} className="w-20" aria-label={t('Weight')} />
          <Button type="submit" size="sm" variant="secondary" disabled={!validTarget}>{t('Link')}</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => { setLinking(false); setLinkTarget(''); setLinkWeight('1') }}>{t('Cancel')}</Button>
        </form>}
      </section>

      {/* The chart, the linked items, then the plan (goal-plan-linked-items; goal-plan-months). */}
      <GoalPlan goal={goal} tasks={model.ctx.allTasks ?? liveTasks ?? []} sourceTasks={liveTasks ?? []} today={today} />

      {average?.source === 'habit'
        ? <HabitValues key={goal.id} goal={goal} habit={fromHabit} result={metricItem?.average?.result} today={today} />
        : average?.source !== 'activities' && goal.metric_kind && !statId && !isHabitNumber(goal.metric_measure_id) && <MetricHistory key={goal.id} goal={goal} entries={entries} today={today}
          shared={!!goal.metric_measure_id && model.goals.some((g) => g.id !== goal.id && g.metric_measure_id === goal.metric_measure_id)}
          recordable={model.measures.find((m) => m.id === goal.metric_measure_id)?.kind !== 'automatic'} />}

      {subGoals.length > 0 && (
        <section aria-label={t('Sub-goals')}>
          <h2 className="mb-2 text-meta font-medium text-muted">{t('Sub-goals')}</h2>
          <ul className="space-y-1.5">
            {subGoals.map((sg) => {
              const item = ev.items.find((i) => i.kind === 'subgoal' && i.id === sg.id)
              const progress = item?.childProgress ?? model.evaluate(sg, subgoalPeriod(goal, sg, period)).progress
              return (
                <li key={sg.id}>
                  <button type="button" onClick={() => navigate({ view: 'goals', id: sg.id })} className="surface-card flex w-full items-center justify-between px-3 py-2 text-start hover:bg-hover">
                    <span className="truncate text-body text-default"><GoalTitle goal={sg} /></span>
                    <span className="text-meta tabular-nums text-muted">{Math.round(progress * 100)}%</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {editing && <GoalForm links={model.links} stats={model.stats} entries={entries} measures={model.measures} goal={goal} goals={model.goals} habits={model.ctx.allTasks ?? model.ctx.tasks} today={today} onClose={() => setEditing(false)} />}
    </PageBody>
  )
}

function SubgoalWeight({ parentId, item, legacy }: { parentId: string; item: GoalItemScore; legacy: boolean }) {
  const [value, setValue] = useState(String(item.weight))
  const changed = Number(value) !== item.weight
  return (
    <form className="mt-1 flex flex-wrap items-center gap-2" onSubmit={(e) => {
      e.preventDefault()
      const weight = Number(value)
      if (changed && Number.isSafeInteger(weight) && weight > 0) {
        act(updateGoal(item.id, { parentEdits: [{ action: 'edit', parentId, legacy, weight }] }))
      }
    }}>
      <label className="flex items-center gap-2 text-meta text-muted">
        {t('Weight')}
        <Input type="number" min={1} step={1} required className="w-20" aria-label={t('Weight for {name}', { name: item.label })}
          value={value} onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (composing(e)) return
            if (e.key === 'Escape') setValue(String(item.weight))
          }} />
      </label>
      {changed && <Button type="submit" variant="secondary" size="sm">{t('Save weight')}</Button>}
    </form>
  )
}

/** A Breakdown item's name: it opens what the item is, when there is a page for it. */
function BreakdownName({ name, open }: { name: string; open: (() => void) | null }) {
  if (!open) return <span className="block truncate text-body text-default">{name}</span>
  return (
    <button type="button" onClick={open} data-goal-breakdown-open
      className="block max-w-full truncate rounded-control text-start text-body text-default hover:underline pointer-coarse:-my-3 pointer-coarse:py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
      {name}
    </button>
  )
}
