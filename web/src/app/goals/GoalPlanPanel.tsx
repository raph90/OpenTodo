// Add to plan (fork change goal-plans, design D7): the panel beside a goal's plan that
// lists the habits, activities and open tasks to drag onto a day. A row's button opens
// the same choice of days, for the keyboard. A planned item dragged back here leaves the plan.
import { useMemo, useRef, useState } from 'react'
import { addDaysISO, formatDateHeading, weekStartOf } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useLiveTasks } from '../../lib/liveTasks'
import { useToday } from '../useViews'
import { ComboboxPanel, EmptyState, Input, ListGroupHeader, Popover, match } from '../../ui'
import { closePanel, openPanel, usePanelOccupantKey } from '../panel'
import { PanelFrame } from '../PanelFrame'
import { habitHue } from '../habits/habitText'
import { HabitTile } from '../habits/HabitTile'
import { dragToPlan, planSourceOn, planSources, PLAN_PANEL_DROP, type SourceRow } from './GoalPlan'

export const GOAL_PLAN_PANEL = 'goal-plan'

/** The plan's days from this week to the end date's week: where the keyboard can plan. */
export function planDaysFrom(today: string, endDate: string): string[] {
  const last = addDaysISO(weekStartOf(endDate), 6)
  const out: string[] = []
  for (let d = weekStartOf(today); d <= last; d = addDaysISO(d, 1)) out.push(d)
  return out
}

/** The Plan action: opens the panel, or closes it when it is open. */
export function useGoalPlanPanel(goalId: string, endDate: string | null | undefined): { open: boolean; toggle: () => void } {
  const open = usePanelOccupantKey() === GOAL_PLAN_PANEL
  const toggle = () => {
    if (open) return closePanel()
    if (endDate) openPanel(GOAL_PLAN_PANEL, () => <GoalPlanPanel goalId={goalId} endDate={endDate} />)
  }
  return { open, toggle }
}

export function GoalPlanPanel({ goalId, endDate }: { goalId: string; endDate: string }) {
  const tasks = useLiveTasks()
  const today = useToday()
  const [query, setQuery] = useState('')
  const sources = useMemo(() => planSources(tasks ?? [], goalId), [tasks, goalId])
  const shown = query.trim() ? sources.filter((s) => match(s.title, query)) : sources
  const days = useMemo(() => planDaysFrom(today, endDate), [today, endDate])
  const groups = [t('Habits'), t('Activities'), t('Tasks')].map((g) => ({ g, rows: shown.filter((s) => s.group === g) })).filter((x) => x.rows.length)
  return (
    <PanelFrame title={t('Add to plan')} testId="goal-plan-panel">
      <div data-drop-target={PLAN_PANEL_DROP} className="min-h-full">
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Find a habit, activity or task…')} aria-label={t('Find')} className="mb-2" />
        {groups.length === 0 && <EmptyState compact title={t('Nothing matches.')} />}
        {groups.map(({ g, rows }) => (
          <div key={g}>
            <ListGroupHeader title={g} level={3} />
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
  const tile = row.source.kind !== 'task'
  return (
    <li data-plan-source-row={row.key}>
      <button ref={anchor} type="button" aria-haspopup="dialog" aria-expanded={picking} aria-label={t('Plan {title} on…', { title: row.title })}
        className="flex min-h-10 w-full cursor-grab items-center gap-2 rounded-control px-2 text-start hover:bg-hover"
        onPointerDown={(e) => dragToPlan(e, row.title, (date) => planSourceOn(goalId, row.source, date))}
        onClick={() => setPicking(true)}>
        {tile && <span data-hue={habitHue(row.row)}><HabitTile series={row.row} size="sm" /></span>}
        <span className="min-w-0 flex-1 truncate text-body">{row.title}</span>
      </button>
      <Popover open={picking} onClose={() => setPicking(false)} anchor={anchor} label={t('Plan on…')} width="sm:w-64">
        <ComboboxPanel label={t('Plan on…')} source={days} getKey={(d) => d} getLabel={(d) => formatDateHeading(d, today)}
          onPick={(d) => { setPicking(false); planSourceOn(goalId, row.source, d) }} />
      </Popover>
    </li>
  )
}
