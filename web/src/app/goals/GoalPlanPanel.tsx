// Add to plan (fork change goal-plans, design D7): the panel beside a goal's plan that
// lists the habits, activities and open tasks to drag onto a day. A row's button opens
// the same choice of days, for the keyboard. A planned item dragged back here leaves the plan.
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDateHeading } from '../../lib/dates'
import { useGoalRows } from '../../lib/localData'
import type { Goal } from '../../lib/types'
import { t } from '../../lib/i18n'
import { useLiveTasks, useTasksOfEveryWorkspace } from '../../lib/liveTasks'
import { useToday } from '../useViews'
import { ComboboxPanel, EmptyState, Input, ListGroupHeader, Popover, match } from '../../ui'
import { closePanel, openPanel, usePanelOccupantKey } from '../panel'
import { PanelFrame } from '../PanelFrame'
import { dragToPlan, planSourceOn, planSources, PLAN_PANEL_DROP, useGoalPlan, type SourceRow } from './GoalPlan'

export const GOAL_PLAN_PANEL = 'goal-plan'

/** The Plan action: opens the panel, or closes it when it is open. */
export function useGoalPlanPanel(goalId: string, endDate: string | null | undefined): { open: boolean; toggle: () => void } {
  const open = usePanelOccupantKey() === GOAL_PLAN_PANEL
  // The goal lost its end date: no plan to add to.
  useEffect(() => { if (open && !endDate) closePanel() }, [open, endDate])
  const toggle = () => {
    if (open) return closePanel()
    if (endDate) openPanel(GOAL_PLAN_PANEL, () => <GoalPlanPanel goalId={goalId} />)
  }
  return { open, toggle }
}

export function GoalPlanPanel({ goalId }: { goalId: string }) {
  const tasks = useLiveTasks()
  const today = useToday()
  const goal = useGoalRows().find((g) => g.id === goalId && !g.deleted_at)
  const [query, setQuery] = useState('')
  const sources = useMemo(() => planSources(tasks ?? [], goalId), [tasks, goalId])
  const shown = query.trim() ? sources.filter((s) => match(s.title, query)) : sources
  // The keyboard's days are the plan's own: every day it lists, earlier weeks included.
  const plan = useGoalPlan(goal ?? ({ id: goalId, target_date: null } as unknown as Goal), useTasksOfEveryWorkspace() ?? tasks ?? [], today)
  const days = useMemo(() => plan?.weeks.flatMap((w) => w.days.map((d) => d.date)) ?? [], [plan])
  const groups = [t('Habits'), t('Activities'), t('Tasks')].map((g) => ({ g, rows: shown.filter((s) => s.group === g) })).filter((x) => x.rows.length)
  return (
    <PanelFrame title={t('Add to plan')} testId="goal-plan-panel">
      <div data-drop-target={PLAN_PANEL_DROP} className="min-h-full">
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Find a habit, activity or task…')} aria-label={t('Find')} className="mb-2" />
        {groups.length === 0 && <EmptyState compact title={t('Nothing matches.')} />}
        {groups.map(({ g, rows }) => (
          <div key={g}>
            <ListGroupHeader title={g} level={3} className="[&_[data-group-chevron-slot]]:hidden ps-2!" />
            <ul className="space-y-0.5">{rows.map((s) => <SourceItem key={s.key} row={s} goalId={goalId} days={days} today={today} />)}</ul>
          </div>
        ))}
      </div>
    </PanelFrame>
  )
}

function SourceItem({ row, goalId, days, today }: { row: SourceRow; goalId: string; days: string[]; today: string }) {
  const [picking, setPicking] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  return (
    <li data-plan-source-row={row.key}>
      <button ref={anchor} type="button" aria-haspopup="dialog" aria-expanded={picking} aria-label={t('Plan {title} on…', { title: row.title })} data-drag-id="goal-plan-source"
        className="flex min-h-10 w-full cursor-grab items-center gap-2 rounded-control px-2 text-start hover:bg-hover"
        onPointerDown={(e) => dragToPlan(e, row.title, (date) => planSourceOn(goalId, row.source, date))}
        onClick={() => setPicking(true)}>
        <span className="min-w-0 flex-1 truncate text-body">{row.title}</span>
      </button>
      <Popover open={picking} onClose={() => setPicking(false)} anchor={anchor} label={t('Plan on…')} width="sm:w-64">
        <ComboboxPanel label={t('Plan on…')} source={days} getKey={(d) => d} getLabel={(d) => formatDateHeading(d, today)}
          onPick={(d) => { setPicking(false); planSourceOn(goalId, row.source, d) }} />
      </Popover>
    </li>
  )
}
