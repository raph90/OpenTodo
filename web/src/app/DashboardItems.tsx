import { useMemo, type ReactNode } from 'react'
import { amountText } from '../lib/activities'
import { addDaysISO } from '../lib/dates'
import type { DashboardKind } from '../lib/dashboardItems'
import { useGoalsEnabled } from '../lib/goalPrefs'
import { useHabitsEnabled } from '../lib/habitPrefs'
import { currentLocale, t } from '../lib/i18n'
import { openTopLevelCountsByProject } from '../lib/liveTasks'
import { useEveryProjectRow, useWorkspaceStateLoaded } from '../lib/localData'
import { formatMeasure, measureReadings, measureSpark, measureValueAt, shownAs } from '../lib/measures'
import type { Task, View } from '../lib/types'
import { Partition } from '../lib/workspaces'
import { Sparkline } from './goals/MeasuresTab'
import { useGoalsModel } from './goals/useGoalsModel'
import { useActivitiesModel } from './habits/activities/useActivitiesModel'
import type { Route } from './router'
import type { ViewData } from './useViews'

export interface DashboardItem {
  kind: DashboardKind
  id: string
  name: string
  route: Route
  reading: () => ReactNode
  activity?: Task
}

type ShowItems = (items: DashboardItem[]) => ReactNode

export function DashboardItems({ dashboard, data, children }: { dashboard: View; data: ViewData; children: ShowItems }) {
  const goals = useGoalsEnabled()
  const habits = useHabitsEnabled()
  const state = useWorkspaceStateLoaded()
  const rows = useEveryProjectRow()
  const partition = useMemo(() => state && new Partition(state.defaultId, state.list.map((w) => w.id), rows), [state, rows])
  const showProjects = dashboard.panels.some((id) => id.startsWith('project:'))
  const counts = useMemo(() => showProjects ? openTopLevelCountsByProject(data.tasks) : null, [showProjects, data.tasks])
  const projects: DashboardItem[] = rows
    .filter((p) => !p.deleted_at && !p.archived && partition && partition.project(p.id) === partition.own(dashboard.workspace_id))
    .map((p) => ({ kind: 'project', id: p.id, name: p.name, route: { view: 'project', id: p.id },
      reading: () => t('{n, plural, one {# open task} other {# open tasks}}', { n: counts?.get(p.id) ?? 0 }) }))
  const withGoals: ShowItems = (items) => habits
    ? <ActivityItems today={data.ctx.today}>{(activities) => children([...items, ...activities])}</ActivityItems>
    : children(items)
  return goals
    ? <GoalItems today={data.ctx.today} showStats={dashboard.panels.some((id) => id.startsWith('stat:'))}>{(items) => withGoals([...projects, ...items])}</GoalItems>
    : withGoals(projects)
}

export function ActivityItems({ today, children }: { today: string; children: ShowItems }) {
  const model = useActivitiesModel(today)
  return children(model.activities.map((a) => ({ kind: 'activity', id: a.id, name: a.title, activity: a,
    route: { view: 'habits', tab: 'activities', activity: a.id },
    reading: () => t('Today: {amount}', { amount: amountText(model.totals(a.id).get(today) ?? 0, a.habit_unit ?? '', currentLocale()) }) })))
}

export function GoalItems({ today, showStats, children }: { today: string; showStats: boolean; children: ShowItems }) {
  const model = useGoalsModel(today, showStats ? 4 : undefined)
  const locale = currentLocale()
  const items: DashboardItem[] = []
  for (const s of model.stats.filter((s) => !s.deleted_at)) items.push({
    kind: 'stat', id: s.id, name: s.title, route: { view: 'goals', tab: 'stats', stat: s.id },
    reading: () => {
      const v = model.statViews.find((x) => x.stat.id === s.id)
      return !v || v.summary.level === null ? t('No reading') : <>{new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(v.summary.level)}
        <Sparkline values={v.levels.slice(-28).map((day) => day.level)} /></>
    },
  })
  for (const g of model.goals) items.push({ kind: 'goal', id: g.id, name: g.title,
    route: { view: 'goals', id: g.id }, reading: () => `${Math.round(model.evaluate(g).progress * 100)}%` })
  for (const m of model.measures.filter((m) => !m.deleted_at)) items.push({
    kind: 'measure', id: m.id, name: m.title, route: { view: 'goals', tab: 'measures', measure: m.id },
    reading: () => {
      const readings = measureReadings(m.id, model.goals, model.rawEntries)
      const value = measureValueAt(m.kind, readings, today)
      return value === null ? t('No reading') : <>{formatMeasure(shownAs(m), value, locale)}
        <Sparkline values={measureSpark(m.kind, readings, today, 4, addDaysISO)} /></>
    },
  })
  return children(items)
}
