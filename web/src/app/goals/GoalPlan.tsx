// A goal's plan (fork change goal-plans, design D7): foldable weeks to the end date,
// every day of an open week, and the tasks and check-ins planned on each, kept,
// missed or still to come, with the week's and the plan's score. A day takes a drop
// from the Add to plan panel and has a + that opens the same choice as a picker.
import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { isListedActivity } from '../../lib/activities'
import { formatDateHeading, formatDateRange, logicalDay, weekStartOf } from '../../lib/dates'
import { readString, writeString } from '../../lib/deviceStorage'
import { goalPlan, planTasks, type PlanItem, type PlanWeek } from '../../lib/goalPlan'
import { movePlanned, planOnDay, unplan, type PlanSource } from '../../lib/goalPlanActions'
import { isOpenHabit } from '../../lib/habits'
import { t } from '../../lib/i18n'
import { parseAway } from '../../lib/away'
import { useUserPrefsRow } from '../../lib/localData'
import { actOnOccurrenceUndoable } from '../../lib/occurrenceActions'
import { isOccurrenceRecord } from '../../lib/recurring'
import { completeUndoable } from '../../lib/undoActions'
import { beginDrag, swallowNextClick } from '../../lib/dnd'
import type { Effect, Goal, Task } from '../../lib/types'
import { ActionMenu, ComboboxPanel, Icon, IconButton, ListGroupHeader, Popover } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { habitHue } from '../habits/habitText'
import { HabitTile } from '../habits/HabitTile'

export const PLAN_DAY = 'plan-day:'
export const PLAN_PANEL_DROP = 'plan-panel'

/** What a plan source row offers: a habit, a listed activity or an open task. */
export interface SourceRow { key: string; source: PlanSource; title: string; group: string; row: Task }

/** The habits, activities and open tasks that can be planned (Add to plan, a day's +). */
export function planSources(tasks: readonly Task[], goalId: string): SourceRow[] {
  const habits: SourceRow[] = [], activities: SourceRow[] = [], open: SourceRow[] = []
  for (const x of tasks) {
    if (x.deleted_at) continue
    if (isListedActivity(x)) activities.push({ key: `activity:${x.id}`, source: { kind: 'activity', id: x.id }, title: x.title, group: t('Activities'), row: x })
    else if (isOpenHabit(x)) habits.push({ key: `habit:${x.id}`, source: { kind: 'habit', id: x.id }, title: x.title, group: t('Habits'), row: x })
    else if (!x.habit && !x.completed_at && !x.series_id && !x.habit_activity && x.plan_goal_id !== goalId) open.push({ key: `task:${x.id}`, source: { kind: 'task', id: x.id }, title: x.title, group: t('Tasks'), row: x })
  }
  const byTitle = (a: SourceRow, b: SourceRow) => a.title.localeCompare(b.title)
  return [...habits.sort(byTitle), ...activities.sort(byTitle), ...open.sort(byTitle)]
}

/** Plan a source on a day, with Undo. */
export function planSourceOn(goalId: string, source: PlanSource, date: string): void {
  act(planOnDay(goalId, source, date).then((r) => { if (r) showUndoToast(r.label, r.entry?.id ?? null) }))
}

/** Begin dragging something onto a day of the plan (or, for a planned item, back to the panel). */
export function dragToPlan(e: ReactPointerEvent, label: string, onDay: (date: string) => void, onPanel?: () => void): void {
  if (e.button !== 0) return
  beginDrag(e.nativeEvent, {
    label,
    onDrop: (target) => {
      swallowNextClick()
      if (target.startsWith(PLAN_DAY)) onDay(target.slice(PLAN_DAY.length))
      else if (target === PLAN_PANEL_DROP) onPanel?.()
    },
  })
}

const openKey = (goalId: string) => `opentodo.goalPlan.open:${goalId}`

/** The weeks open on this device: the current week until the user folds or opens one. */
function useOpenWeeks(goalId: string, current: string): [Set<string>, (start: string) => void] {
  const [open, setOpen] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(readString(openKey(goalId)) ?? 'null') ?? [current]) } catch { return new Set([current]) }
  })
  const toggle = (start: string) => setOpen((was) => {
    const next = new Set(was)
    if (!next.delete(start)) next.add(start)
    writeString(openKey(goalId), JSON.stringify([...next]))
    return next
  })
  return [open, toggle]
}

/** The plan's score as the header and the goals list say it. */
export const planScoreText = (score: number | null) => (score === null ? '' : t('{n}%', { n: score }))

/** A goal's plan, ready to draw: null for a goal without an end date. */
export function useGoalPlan(goal: Goal, tasks: readonly Task[], today: string) {
  const prefs = useUserPrefsRow()
  return useMemo(() => {
    if (!goal.target_date) return null
    const away = parseAway(prefs?.away)
    return goalPlan(goal.target_date, planTasks(goal.id, tasks), { today, dayOf: (ms) => logicalDay(ms), away }, (iso) => weekStartOf(iso))
  }, [goal.id, goal.target_date, tasks, today, prefs?.away])
}

/** Each goal's plan score, for the goals list; a goal without an end date or a counted item has none. */
export function usePlanScores(goals: readonly Goal[], tasks: readonly Task[], today: string): Map<string, number> {
  const prefs = useUserPrefsRow()
  return useMemo(() => {
    const away = parseAway(prefs?.away)
    const byGoal = new Map<string, Task[]>()
    for (const x of tasks) if (x.plan_goal_id && !x.deleted_at) byGoal.set(x.plan_goal_id, [...(byGoal.get(x.plan_goal_id) ?? []), x])
    const out = new Map<string, number>()
    for (const g of goals) {
      const mine = byGoal.get(g.id)
      if (!g.target_date || !mine) continue
      const plan = goalPlan(g.target_date, mine, { today, dayOf: (ms) => logicalDay(ms), away }, (iso) => weekStartOf(iso))
      if (plan.score !== null) out.set(g.id, plan.score)
    }
    return out
  }, [goals, tasks, today, prefs?.away])
}

export function GoalPlan({ goal, tasks, effects, today }: { goal: Goal; tasks: readonly Task[]; effects: readonly Effect[]; today: string }) {
  const plan = useGoalPlan(goal, tasks, today)
  const current = weekStartOf(today)
  const [open, toggle] = useOpenWeeks(goal.id, current)
  const sources = useMemo(() => planSources(tasks, goal.id), [tasks, goal.id])
  const activityTasks = useMemo(() => new Set(effects.filter((e) => !e.deleted_at && e.source_kind === 'task' && e.target_kind === 'activity').map((e) => e.source_id)), [effects])
  const seriesById = useMemo(() => new Map(tasks.map((x) => [x.id, x])), [tasks])
  if (!plan) return null
  const days = plan.weeks.flatMap((w) => w.days.map((d) => d.date))
  const row = (item: PlanItem) => <PlanItemRow key={item.task.id} item={item} days={days} today={today}
    series={item.task.series_id ? seriesById.get(item.task.series_id) : undefined} activity={activityTasks.has(item.task.id)} />
  return (
    <section className="mb-6" aria-label={t('Plan')} data-goal-plan={goal.id}>
      <h2 className="mb-2 flex items-baseline gap-2 text-meta font-medium text-muted">
        {t('Plan')}
        {plan.score !== null && <span className="tabular-nums text-strong" data-plan-score>{planScoreText(plan.score)}</span>}
      </h2>
      {plan.weeks.map((w) => (
        <WeekGroup key={w.start} week={w} open={open.has(w.start)} onToggle={() => toggle(w.start)} future={w.start > current}>
          {w.days.map((d) => (
            <PlanDay key={d.date} date={d.date} today={today} goalId={goal.id} sources={sources}>{d.items.map(row)}</PlanDay>
          ))}
        </WeekGroup>
      ))}
      {plan.after.length > 0 && <ListGroupHeader title={t('After the end date')} bar />}
      {plan.after.length > 0 && <ul data-plan-after>{plan.after.map(row)}</ul>}
      {plan.noDay.length > 0 && <ListGroupHeader title={t('No day')} bar />}
      {plan.noDay.length > 0 && <ul data-plan-no-day>{plan.noDay.map(row)}</ul>}
    </section>
  )
}

function WeekGroup({ week, open, onToggle, future, children }: { week: PlanWeek; open: boolean; onToggle: () => void; future: boolean; children: React.ReactNode }) {
  const planned = week.days.reduce((n, d) => n + d.items.length, 0)
  const range = formatDateRange(week.start, week.end, { day: 'numeric', month: 'short' })
  const detail = future && week.counted === 0
    ? (planned ? t('{n} planned', { n: planned }) : range)
    : week.score === null ? range : t('{range} · {kept} of {counted} · {score}', { range, kept: week.kept, counted: week.counted, score: planScoreText(week.score) })
  return (
    <div data-plan-week={week.start}>
      <ListGroupHeader title={t('Week {n}', { n: week.n })} detail={detail} bar collapsed={!open} onToggle={onToggle} />
      {open && <ul className="mb-2">{children}</ul>}
    </div>
  )
}

function PlanDay({ date, today, goalId, sources, children }: { date: string; today: string; goalId: string; sources: SourceRow[]; children: React.ReactNode }) {
  const [adding, setAdding] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const name = formatDateHeading(date, today)
  return (
    <li className="group/day rounded-control px-2 py-1 data-[drop-active]:bg-selected" data-drop-target={`${PLAN_DAY}${date}`} data-plan-day={date}>
      <div className="flex min-h-9 items-center gap-2">
        <span className={`min-w-0 flex-1 text-meta ${date === today ? 'font-semibold text-strong' : 'text-muted'}`}>{name}</span>
        <IconButton ref={anchor} icon="plus" size="sm" label={t('Plan something on {day}', { day: name })} onClick={() => setAdding(true)} data-plan-add={date} />
      </div>
      <ul>{children}</ul>
      <Popover open={adding} onClose={() => setAdding(false)} anchor={anchor} label={t('Plan on {day}', { day: name })} width="sm:w-72">
        <ComboboxPanel label={t('Plan on {day}', { day: name })} placeholder={t('Find a habit, activity or task…')} source={sources}
          getKey={(s) => s.key} getLabel={(s) => s.title} getGroup={(s) => s.group}
          onPick={(s) => { setAdding(false); planSourceOn(goalId, s.source, date) }} />
      </Popover>
    </li>
  )
}

function PlanItemRow({ item, days, today, series, activity }: { item: PlanItem; days: string[]; today: string; series?: Task; activity: boolean }) {
  const task = item.task
  const record = isOccurrenceRecord(task)
  const done = item.status === 'kept' || (!!task.completed_at && !task.skipped)
  const complete = () => {
    if (record && task.series_id && task.occurrence_date) {
      if (done) return
      act(actOnOccurrenceUndoable(task.series_id, task.occurrence_date, { kind: 'complete' }).then((r) => { if (r) showUndoToast(r.label, r.entry?.id ?? null) }))
    } else {
      act(completeUndoable(task.id, !done).then((r) => showUndoToast(r.label, r.entry?.id ?? null)))
    }
  }
  const remove = () => act(unplan(task.id).then((r) => { if (r) showUndoToast(r.label, r.entry?.id ?? null) }))
  const move = (date: string) => act(movePlanned(task.id, date).then((r) => { if (r) showUndoToast(r.label, r.entry?.id ?? null) }))
  const tile = record && series ? series : activity ? task : null
  return (
    <li className="flex min-h-10 items-center gap-2 rounded-control hover:bg-hover" data-plan-item={task.id} data-plan-status={item.status}
      onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('button')) dragToPlan(e, task.title, move, remove) }}>
      <button type="button" onClick={complete} aria-pressed={done} aria-label={done ? t('{title}: done', { title: task.title }) : t('Complete {title}', { title: task.title })}
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${done ? 'border-transparent bg-accent text-on-accent' : 'border-strong text-transparent hover:text-faint'}`} data-plan-check>
        <Icon name="check" size="xs" />
      </button>
      {tile && <span data-hue={habitHue(tile)}><HabitTile series={tile} size="sm" /></span>}
      <span className={`min-w-0 flex-1 truncate text-body ${done ? 'text-muted' : 'text-default'}`}>{task.title}</span>
      {item.status === 'missed' && <span className="shrink-0 text-meta text-danger" data-plan-missed>{t('Missed')}</span>}
      {item.status === 'excluded' && <span className="shrink-0 text-meta text-faint">{t('Away')}</span>}
      <ActionMenu label={t('Menu for {title}', { title: task.title })} title={task.title} trigger={<Icon name="ellipsis" size="sm" />} groups={[{
        items: [
          { id: 'move', kind: 'picker', label: t('Move to…'), icon: 'calendar-days', picker: {
            title: t('Move to'), source: days.filter((d) => d !== item.day).map((d) => ({ d })), getKey: (x: { d: string }) => x.d,
            getLabel: (x: { d: string }) => formatDateHeading(x.d, today), onPick: (x: { d: string }) => { move(x.d) },
          } },
          { id: 'remove', kind: 'action', label: t('Remove from plan'), icon: 'x', onSelect: remove },
        ],
      }]} />
    </li>
  )
}

