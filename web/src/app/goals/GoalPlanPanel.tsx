// Add to plan (fork changes goal-plans D7, goal-plan-sources): the panel beside a goal's
// plan. Its "Plan from" picker is the Calendar planning list's, with Habits and Activities
// first; the panel lists the chosen source to drag onto a day. A row's button opens the
// same choice of days, for the keyboard. A planned item dragged back here leaves the plan.
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDateHeading } from '../../lib/dates'
import { readString, writeString } from '../../lib/deviceStorage'
import { useGoalLinkRows, useGoalRows, useLabels, useProjectsOfEveryWorkspace } from '../../lib/localData'
import { goalRelationships } from '../../lib/goalRelationships'
import { undatedTasks } from '../../lib/goalPlanLinks'
import type { Goal, Project, Task } from '../../lib/types'
import { t } from '../../lib/i18n'
import { useTasksOfEveryWorkspace } from '../../lib/liveTasks'
import { useViewData } from '../useViews'
import { ComboboxPanel, EmptyState, hueFor, Icon, Input, Popover, match, type IconName } from '../../ui'
import { closePanel, openPanel, usePanelOccupantKey } from '../panel'
import { PanelFrame } from '../PanelFrame'
import { planSources as calendarSources, planSourceTasks, resolveSource, type PlanSource as ListSource, type PlanSourceKind } from '../calendar/planSource'
import { emptyTree, PlanProjectTree } from './PlanProjectTree'
import { dragToPlan, plannableTask, planSourceOn, planSources, PLAN_PANEL_DROP, taskRow, useGoalPlan, type SourceRow } from './GoalPlan'

export const GOAL_PLAN_PANEL = 'goal-plan'

/** The panel's source on this device, apart from the Calendar's (goal-plan-sources). */
const SOURCE_KEY = 'opentodo.goalPlan.source'
const HABITS = 'habits', ACTIVITIES = 'activities', UNDATED = 'undated'
const KIND_ICON: Record<PlanSourceKind, IconName> = { list: 'inbox', project: 'folder', label: 'tag', view: 'filter' }
const LIST_ICON: Record<string, IconName> = { [HABITS]: 'repeat', [ACTIVITIES]: 'activity', [UNDATED]: 'calendar-days', inbox: 'inbox', nodate: 'calendar-days', overdue: 'hourglass' }
const iconOf = (s: ListSource): IconName => (s.kind === 'list' ? LIST_ICON[s.key] ?? 'inbox' : KIND_ICON[s.kind])

/** The Plan action: opens the panel, or closes it when it is open. */

/** The tree holds no archived project (buildProjectTree leaves them out), so its lists skip the workspace-wide archive scan (PR 206 review). */
const NO_PROJECTS: readonly Project[] = []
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

/** The Plan tab's goal on this device: the goal its panel plans for (goal-plan-tab). */
const GOAL_KEY = 'opentodo.planTab.goal'

/**
 * `goalId`: the goal page's own goal. Without one (the Plan tab), a "For" picker chooses
 * among the open goals with an end date, and `days` are the keyboard's days to plan on.
 */
export function GoalPlanPanel({ goalId: fixed, days: given }: { goalId?: string; days?: readonly string[] }) {
  const { views, projects, tasks, ctx } = useViewData()
  const labels = useLabels()
  const today = ctx.today
  const goalRows = useGoalRows()
  const choices = useMemo(() => goalRows.filter((g) => !g.deleted_at && !g.done_at && g.target_date), [goalRows])
  const [stored, setStored] = useState(() => readString(GOAL_KEY))
  const goalId = fixed ?? (choices.find((g) => g.id === stored) ?? choices[0])?.id ?? ''
  const goal = goalRows.find((g) => g.id === goalId && !g.deleted_at)
  const [choosing, setChoosing] = useState(false)
  const goalAnchor = useRef<HTMLButtonElement>(null)
  const goalLinks = useGoalLinkRows()
  const allProjects = useProjectsOfEveryWorkspace()
  const parents = useMemo(() => goalRelationships(goalRows, goalLinks).parents, [goalRows, goalLinks])
  const [query, setQuery] = useState('')
  const [key, setKey] = useState(() => readString(SOURCE_KEY) ?? HABITS)
  const [picking, setPicking] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const sources = useMemo<ListSource[]>(() => [
    { key: HABITS, kind: 'list', label: t('Habits') },
    { key: ACTIVITIES, kind: 'list', label: t('Activities') },
    // The goal's linked projects' and labels' tasks with no date at all (goal-plan-linked-items D8).
    { key: UNDATED, kind: 'list', label: t('Undated') },
    // The plan's own Activities source comes first; the calendar's is the same list.
    ...calendarSources({ projects, labels, views }).filter((s) => s.key !== ACTIVITIES),
  ], [projects, labels, views])
  const chosen = resolveSource(key, sources)
  const rows = useMemo<SourceRow[]>(() => {
    if (chosen.key === HABITS || chosen.key === ACTIVITIES) {
      const group = chosen.key === HABITS ? t('Habits') : t('Activities')
      return planSources(tasks, goalId).filter((s) => s.group === group)
    }
    const q = query.trim()
    if (chosen.key === UNDATED) {
      return undatedTasks(goalId, goalLinks, tasks, allProjects, parents).filter((x) => plannableTask(x, goalId) && (!q || match(q, x.title).tier > 0))
        .sort((a, b) => a.title.localeCompare(b.title)).map(taskRow)
    }
    // The find field filters before the source's limit, so it reaches every task the source holds.
    return planSourceTasks(chosen, { projects, labels, views, tasks, today, ctx }, (x) => plannableTask(x, goalId) && (!q || match(q, x.title).tier > 0)).map(taskRow)
  }, [chosen, tasks, goalId, projects, labels, views, today, ctx, query, goalLinks, allProjects, parents])
  const shown = query.trim() ? rows.filter((s) => match(query, s.title).tier > 0) : rows
  // A project lists its sub-projects beneath it, each with its own tasks (goal-plan-project-tree).
  const tree = chosen.kind === 'project' ? chosen.key.slice('project:'.length) : null
  // Each project's tasks once per data change, so a keystroke reads only that project's (PR 206 review).
  const byProject = useMemo(() => {
    const out = new Map<string, Task[]>()
    if (tree) for (const x of tasks) {
      if (!x.project_id) continue
      const bucket = out.get(x.project_id)
      if (bucket) bucket.push(x)
      else out.set(x.project_id, [x])
    }
    return out
  }, [tasks, tree])
  const rowsOf = useMemo(() => {
    const cache = new Map<string, SourceRow[]>()
    const q = query.trim()
    return (id: string) => {
      let r = cache.get(id)
      if (!r) cache.set(id, r = planSourceTasks({ kind: 'project', key: `project:${id}`, label: '' }, { projects: NO_PROJECTS, labels, views, tasks: byProject.get(id) ?? [], today, ctx }, (x) => plannableTask(x, goalId) && (!q || match(q, x.title).tier > 0)).map(taskRow))
      return r
    }
  }, [labels, views, byProject, today, ctx, goalId, query])
  const nothing = tree ? emptyTree(tree, projects, rowsOf) : shown.length === 0
  // The keyboard's days are the plan's own: every day it lists, earlier weeks included.
  const plan = useGoalPlan(goal ?? ({ id: goalId, target_date: null } as unknown as Goal), useTasksOfEveryWorkspace() ?? tasks, today)
  const planDays = useMemo(() => plan?.weeks.flatMap((w) => w.days.map((d) => d.date)) ?? [], [plan])
  const days = given ? [...given] : planDays
  const group: Record<PlanSourceKind, string> = { list: t('Lists'), project: t('Projects'), label: t('Labels'), view: t('Saved views') }
  return (
    <PanelFrame title={t('Add to plan')} testId="goal-plan-panel"
      actions={(
        <>
          <button ref={anchor} type="button" aria-label={t('Plan from')} aria-haspopup="dialog" aria-expanded={picking} data-plan-source={chosen.key}
            onClick={() => setPicking(true)}
            className="inline-flex min-h-8 min-w-0 max-w-48 items-center gap-1 rounded-control border border-default px-2.5 py-1 text-meta text-muted hover:bg-sunken dark:hover:bg-raised">
            <Icon name={iconOf(chosen)} size="xs" /><span className="min-w-0 truncate">{chosen.label}</span><Icon name="chevron-down" size="xs" />
          </button>
          <Popover open={picking} onClose={() => setPicking(false)} anchor={anchor} label={t('Plan from')} align="end" width="sm:w-80" className="p-2">
            <ComboboxPanel<ListSource>
              label={t('Plan from')}
              placeholder={t('Find a project, label or view…')}
              emptyText={t('Nothing matches.')}
              source={sources}
              getKey={(s) => s.key}
              getLabel={(s) => s.label}
              getGroup={(s) => group[s.kind]}
              selected={[chosen.key]}
              renderLeading={(s) => (
                <span aria-hidden className="flex h-6 w-6 items-center justify-center text-faint" data-hue={s.color ? hueFor(s.color) : undefined}>
                  <Icon name={iconOf(s)} className={s.color ? 'text-hue-solid' : undefined} />
                </span>
              )}
              onPick={(s) => { setKey(s.key); writeString(SOURCE_KEY, s.key); setQuery('') }}
              onClose={() => setPicking(false)}
            />
          </Popover>
        </>
      )}>
      <div data-drop-target={PLAN_PANEL_DROP} className="min-h-full">
        {!fixed && (
          <div className="mb-2 flex items-center gap-2 text-meta text-muted">
            {t('For')}
            <button ref={goalAnchor} type="button" aria-haspopup="dialog" aria-expanded={choosing} aria-label={t('Plan for')} data-plan-for={goalId}
              onClick={() => setChoosing(true)} disabled={!choices.length}
              className="inline-flex min-h-8 min-w-0 flex-1 items-center gap-1 rounded-control border border-default px-2.5 py-1 text-start text-body text-strong hover:bg-sunken dark:hover:bg-raised">
              <span className="min-w-0 flex-1 truncate">{goal?.title ?? t('No goal with an end date')}</span><Icon name="chevron-down" size="xs" />
            </button>
            <Popover open={choosing} onClose={() => setChoosing(false)} anchor={goalAnchor} label={t('Plan for')} width="sm:w-72" className="p-2">
              <ComboboxPanel<Goal> label={t('Plan for')} placeholder={t('Find a goal…')} source={choices} getKey={(g) => g.id} getLabel={(g) => g.title}
                selected={[goalId]} onPick={(g) => { setStored(g.id); writeString(GOAL_KEY, g.id); setChoosing(false) }} onClose={() => setChoosing(false)} />
            </Popover>
          </div>
        )}
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Find in {source}…', { source: chosen.label })} aria-label={t('Find')} className="mb-2" />
        {nothing && <EmptyState compact title={t('Nothing to plan here.')} />}
        <ul className="space-y-0.5" aria-label={chosen.label}>
          {goalId && (tree
            ? <PlanProjectTree rootId={tree} projects={projects} rowsOf={rowsOf} searching={!!query.trim()} renderRow={(s) => <SourceItem key={s.key} row={s} goalId={goalId} days={days} today={today} />} />
            : shown.map((s) => <SourceItem key={s.key} row={s} goalId={goalId} days={days} today={today} />))}
        </ul>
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
