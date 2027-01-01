// A goal's plan (fork change goal-plans, design D7): foldable weeks to the end date,
// every day of an open week, and the tasks and check-ins planned on each, kept,
// missed or still to come, with the week's and the plan's score. A day takes a drop
// from the Add to plan panel and has a + that opens the same choice as a picker.
import { Fragment, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { isListedActivity } from '../../lib/activities'
import { currentDateTime, formatDateHeading, formatDateParts, formatDateRange, logicalDay, weekStartOf } from '../../lib/dates'
import { readString, writeString } from '../../lib/deviceStorage'
import { goalPlan, onPlanOf, planMonths, planTasks, type PlanContext, type PlanItem, type PlanMonth, type PlanWeek } from '../../lib/goalPlan'
import { unplan, type PlanSource } from '../../lib/goalPlanActions'
import { linkedPlan, planWindow, type LinkedPlan } from '../../lib/goalPlanLinks'
import { completeItem, dragOpens, itemMove, PeriodCircles, planDragPeriod, planLanded, SectorList, StartRow } from './planLinked'
import { DayTick, PickedBar, planOnPicked, tickDay, tickDays, usePickedDays, useTicksWithin } from './planSelection'
import { isOpenHabit } from '../../lib/habits'
import { t } from '../../lib/i18n'
import { parseAway } from '../../lib/away'
import { useGoalLinkRows, useGoalRows, useProjectsOfEveryWorkspace, useUserPrefsRow } from '../../lib/localData'
import { goalRelationships } from '../../lib/goalRelationships'
import { goalDeadlines, type PlanDeadline } from '../../lib/projectDates'
import { navigate } from '../router'
import { openTaskPanel } from '../panel'
import { beginDrag, swallowNextClick } from '../../lib/dnd'
import type { Goal, GoalLink, Project, Task } from '../../lib/types'
import { ActionMenu, ComboboxPanel, Icon, IconButton, ListGroupHeader, Popover, ProgressRing } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { DayNoteHost } from '../habits/DayNoteDialog'
import { checkInItems, checkInLabel, CheckInMarkView, checkInNote, CheckInNoteLine, futureAvoid, PlanHabitsProvider, planTickTone, PlanStatusWord, useCheckIn } from './planCheckIn'

export const PLAN_DAY = 'plan-day:'
export const PLAN_PANEL_DROP = 'plan-panel'

/** What a plan source row offers: a habit, a listed activity or an open task. */
export interface SourceRow { key: string; source: PlanSource; title: string; group: string; row: Task }

/** A plain open task this goal's plan can take: not a habit, check-in or activity, nor on the plan already. */
export function plannableTask(x: Task, goalId: string): boolean {
  return !x.deleted_at && !x.habit && !x.completed_at && !x.series_id && !x.habit_activity && !onPlanOf(x, goalId)
}

/** A task as a plan source row. */
export const taskRow = (x: Task): SourceRow => ({ key: `task:${x.id}`, source: { kind: 'task', id: x.id }, title: x.title, group: t('Tasks'), row: x })

/** The habits, activities and open tasks that can be planned (a day's +; the panel's Habits and Activities). */
export function planSources(tasks: readonly Task[], goalId: string): SourceRow[] {
  const habits: SourceRow[] = [], activities: SourceRow[] = [], open: SourceRow[] = []
  for (const x of tasks) {
    if (x.deleted_at) continue
    if (isListedActivity(x)) activities.push({ key: `activity:${x.id}`, source: { kind: 'activity', id: x.id }, title: x.title, group: t('Activities'), row: x })
    else if (isOpenHabit(x)) habits.push({ key: `habit:${x.id}`, source: { kind: 'habit', id: x.id }, title: x.title, group: t('Habits'), row: x })
    else if (plannableTask(x, goalId)) open.push(taskRow(x))
  }
  const byTitle = (a: SourceRow, b: SourceRow) => a.title.localeCompare(b.title)
  return [...habits.sort(byTitle), ...activities.sort(byTitle), ...open.sort(byTitle)]
}

/** Plan a source on a day, or on every ticked day when the day is ticked (goal-plan-days), with Undo. */
export function planSourceOn(goalId: string, source: PlanSource, date: string): void {
  planOnPicked(goalId, source, date)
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

const foldKey = (goalId: string) => `opentodo.goalPlan.folds:${goalId}`

/**
 * Whether each week is open on this device: the user's own choice for a week they folded
 * or opened, else open only while it is the current week (so next week opens when it comes).
 */
function useOpenWeeks(goalId: string, current: string): [(start: string) => boolean, (start: string) => void, (start: string) => void] {
  const [chosen, setChosen] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(readString(foldKey(goalId)) ?? '{}') ?? {} } catch { return {} }
  })
  const isOpen = (start: string) => chosen[start] ?? start === current
  const toggle = (start: string) => setChosen((was) => {
    const next = { ...was, [start]: !(was[start] ?? start === current) }
    writeString(foldKey(goalId), JSON.stringify(next))
    return next
  })
  const reveal = (start: string) => setChosen((was) => {
    if (was[start] ?? start === current) return was
    const next = { ...was, [start]: true }
    writeString(foldKey(goalId), JSON.stringify(next))
    return next
  })
  return [isOpen, toggle, reveal]
}

/** The plan's score as the header and the goals list say it. */
export const planScoreText = (score: number | null) => (score === null ? '' : t('{n}%', { n: score }))

/** A plan's score with its pie (goal-plan-pie): the kept share filled beside the percentage. */
export function PlanScore({ score, size = 12 }: { score: number; size?: 12 | 14 }) {
  return <span className="inline-flex items-center gap-1 align-middle tabular-nums" data-plan-pie={score}><ProgressRing value={score / 100} size={size} pie />{planScoreText(score)}</span>
}

/** How a plan's items are judged today: the away period and which series are habits. */
export function usePlanContext(tasks: readonly Task[], today: string): PlanContext {
  const prefs = useUserPrefsRow()
  const goals = useGoalRows()
  const links = useGoalLinkRows()
  const parents = useMemo(() => goalRelationships(goals, links).parents, [goals, links])
  return useMemo(() => ({
    parents,
    today, dayOf: (ms: number) => logicalDay(ms), away: parseAway(prefs?.away),
    habits: new Set(tasks.filter((x) => x.habit && !x.series_id).map((x) => x.id)),
    avoid: new Set(tasks.filter((x) => x.habit && !x.series_id && x.habit_mode === 'avoid').map((x) => x.id)),
  }), [tasks, today, prefs?.away, parents])
}

/** What a goal's links put on its plan within its dates (goal-plan-linked-items), or undefined without an end date. */
export function goalLinks(goal: Goal, links: readonly GoalLink[], tasks: readonly Task[], projects: readonly Project[], ctx: PlanContext): LinkedPlan | undefined {
  const window = planWindow(goal, ctx.dayOf, (iso) => weekStartOf(iso))
  return window ? linkedPlan({ goalId: goal.id, window, links, tasks, projects, weekStart: currentDateTime().weekStart }, ctx) : undefined
}

/** A goal's plan, ready to draw: null for a goal without an end date. */
export function useGoalPlan(goal: Goal, tasks: readonly Task[], today: string) {
  const ctx = usePlanContext(tasks, today)
  const links = useGoalLinkRows()
  // Goals and their links are account-wide: a linked project in another workspace counts here too.
  const projects = useProjectsOfEveryWorkspace()
  return useMemo(() => goal.target_date
    ? goalPlan(goal.target_date, planTasks(goal.id, tasks, ctx.parents), ctx, (iso) => weekStartOf(iso), goalLinks(goal, links, tasks, projects, ctx))
    : null,
  [goal, tasks, ctx, links, projects])
}

/** Each goal's plan score, for the goals list: its planned and linked items scored. */
export function usePlanScores(goals: readonly Goal[], tasks: readonly Task[], today: string): Map<string, number> {
  const ctx = usePlanContext(tasks, today)
  const links = useGoalLinkRows()
  const projects = useProjectsOfEveryWorkspace()
  return useMemo(() => {
    const out = new Map<string, number>()
    for (const g of goals) {
      if (!g.target_date) continue
      const plan = goalPlan(g.target_date, planTasks(g.id, tasks, ctx.parents), ctx, (iso) => weekStartOf(iso), goalLinks(g, links, tasks, projects, ctx))
      if (plan.score !== null) out.set(g.id, plan.score)
    }
    return out
  }, [goals, tasks, ctx, links, projects])
}

/** `tasks`: every workspace's, for the plan (goals are the account's); `sourceTasks`: the current workspace's, for the picker. */
export function GoalPlan({ goal, tasks, sourceTasks = tasks, today }: { goal: Goal; tasks: readonly Task[]; sourceTasks?: readonly Task[]; today: string }) {
  const plan = useGoalPlan(goal, tasks, today)
  const current = weekStartOf(today)
  const [open, toggle, reveal] = useOpenWeeks(goal.id, current)
  const drag = planDragPeriod.use()
  const landed = planLanded.use()
  useEffect(() => {
    if (!landed) return
    reveal(weekStartOf(landed))
    planLanded.set(null)
  }, [landed]) // eslint-disable-line react-hooks/exhaustive-deps
  const sources = useMemo(() => planSources(sourceTasks, goal.id), [sourceTasks, goal.id])
  const links = useGoalLinkRows()
  // Goals and their links are account-wide: a linked project in another workspace keeps its deadlines here (PR 166 review).
  const projects = useProjectsOfEveryWorkspace()
  const deadlines = useMemo(() => goalDeadlines(goal.id, links, projects), [goal.id, links, projects])
  const ticked = usePickedDays(goal.id)
  const days = useMemo(() => plan?.weeks.flatMap((w) => w.days.map((d) => d.date)) ?? [], [plan])
  useTicksWithin(goal.id, days)
  if (!plan) return null
  const picking = { goalId: goal.id, ticked, order: days, today }
  const row = (item: PlanItem) => item.start
    ? <StartRow key={`start:${item.task.id}`} item={item} />
    : <PlanItemRow key={item.task.id} item={item} days={days} today={today} goalId={goal.id} />
  // Month sections once the plan spans more than one month, or holds a monthly habit's circles or a month's sector (goal-plan-months).
  const months = planMonths(plan.weeks, plan.monthCircles, plan.monthSector)
  const showMonths = months.length > 1 || months.some((m) => m.circles.length || m.sector.length)
  return (
    <PlanHabitsProvider tasks={tasks}>
    <section className="mb-6" aria-label={t('Plan')} data-goal-plan={goal.id}>
      <h2 className="mb-2 flex items-baseline gap-2 text-meta font-medium text-muted">
        {t('Plan')}
        {plan.score !== null && <span className="self-center text-strong" data-plan-score><PlanScore score={plan.score} size={14} /></span>}
      </h2>
      {plan.weeks.map((w) => (
        <Fragment key={w.start}>
          {showMonths && months.find((m) => m.weeks[0] === w) && <MonthHeader month={months.find((m) => m.weeks[0] === w)!} picking={picking} goalId={goal.id} />}
          <WeekGroup week={w} level={showMonths ? 4 : 3} open={open(w.start) || dragOpens(drag, w.start, w.end)} onToggle={() => toggle(w.start)} future={w.start > current} picking={picking} goalId={goal.id}>
            {w.days.map((d) => (
              <PlanDay key={d.date} date={d.date} today={today} goalId={goal.id} sources={sources} empty={d.items.length === 0 && !deadlines.has(d.date)} picking={picking}>
                {deadlines.get(d.date)?.map((x) => <DeadlineRow key={x.id} deadline={x} />)}
                {d.items.map(row)}
              </PlanDay>
            ))}
          </WeekGroup>
        </Fragment>
      ))}
      {plan.after.length > 0 && <ListGroupHeader title={t('After the end date')} bar level={3} />}
      {plan.after.length > 0 && <ul data-plan-after>{plan.after.map(row)}</ul>}
      {plan.noDay.length > 0 && <ListGroupHeader title={t('No day')} bar level={3} />}
      {plan.noDay.length > 0 && <ul data-plan-no-day>{plan.noDay.map(row)}</ul>}
      <PickedBar goalId={goal.id} sources={sources} />
      <DayNoteHost />
    </section>
    </PlanHabitsProvider>
  )
}

/** The ticks a plan's headings and days share (goal-plan-days). */
interface Picking { goalId: string; ticked: ReadonlySet<string>; order: readonly string[]; today: string }

/** A tick box for a run of days from today on: none when they are all past. */
function GroupTick({ picking: p, days, label }: { picking: Picking; days: readonly string[]; label: string }) {
  const ahead = days.filter((d) => d >= p.today)
  if (!ahead.length) return null
  const n = ahead.filter((d) => p.ticked.has(d)).length
  return <DayTick label={label} checked={n === ahead.length} mixed={n > 0 && n < ahead.length} reveal={false} onTick={() => tickDays(p.goalId, ahead)} data-plan-tick-group="" />
}

/** A month's heading over its weeks: its name, and kept of counted with its score once anything counts. */
function MonthHeader({ month: m, picking, goalId }: { month: PlanMonth; picking: Picking; goalId: string }) {
  const name = formatDateParts(`${m.month}-01`, { month: 'long', year: 'numeric' })
  // Every plan day of the month, also those in a week that started the month before.
  const days = picking.order.filter((d) => d.startsWith(m.month))
  return (
    <>
    <h3 className="mt-4 mb-1 flex items-center gap-2 text-body font-semibold text-strong first:mt-0" data-plan-month={m.month}>
      <GroupTick picking={picking} days={days} label={t('Tick the days of {month}', { month: name })} />
      {name}
      {m.score !== null && <span className="text-meta font-normal tabular-nums text-muted" data-plan-month-score>{t('{kept} of {counted} · ', { kept: m.kept, counted: m.counted })}<PlanScore score={m.score} /></span>}
    </h3>
    {/* A monthly habit's circles and the month's sector tasks, under its heading (goal-plan-linked-items). */}
    <PeriodCircles circles={m.circles} goalId={goalId} days={picking.order} today={picking.today} />
    <SectorList items={m.sector} days={picking.order} today={picking.today} />
    </>
  )
}

/** A linked project's deadline on its day: a marker the plan is drawn against, opening the project. */
function DeadlineRow({ deadline }: { deadline: PlanDeadline }) {
  return (
    <li className="flex min-h-8 items-center" data-plan-deadline={deadline.id}>
      <button type="button" className="flex min-w-0 items-center gap-2 rounded-control px-1 text-meta text-muted hover:bg-hover"
        onClick={() => navigate({ view: 'project', id: deadline.id })}>
        <Icon name="flag" size="xs" className="text-danger" />
        <span className="min-w-0 truncate">{t('{name} is due', { name: deadline.name })}</span>
      </button>
    </li>
  )
}

function WeekGroup({ week, open, onToggle, future, level, picking, goalId, children }: { week: PlanWeek; open: boolean; onToggle: () => void; future: boolean; level: 3 | 4; picking: Picking; goalId: string; children: React.ReactNode }) {
  const planned = week.days.reduce((n, d) => n + d.items.length, 0) + week.circles.length + week.sector.length
  const range = formatDateRange(week.start, week.end, { day: 'numeric', month: 'short' })
  const detail = future && week.counted === 0
    ? (planned ? t('{range} · {n} planned', { range, n: planned }) : range)
    : week.score === null ? range
      : <>{t('{range} · {kept} of {counted} · ', { range, kept: week.kept, counted: week.counted })}<PlanScore score={week.score} /></>
  return (
    <div data-plan-week={week.start}>
      <ListGroupHeader title={t('Week {n}', { n: week.n })} detail={detail} bar level={level} collapsed={!open} onToggle={onToggle} actionsAlwaysVisible
        actions={<GroupTick picking={picking} days={week.days.map((d) => d.date)} label={t('Tick the days of week {n}', { n: week.n })} />} />
      {open && <PeriodCircles circles={week.circles} goalId={goalId} days={week.days.map((d) => d.date)} today={picking.today} />}
      {open && <SectorList items={week.sector} days={week.days.map((d) => d.date)} today={picking.today} />}
      {open && <ul className="mb-2">{children}</ul>}
    </div>
  )
}

function PlanDay({ date, today, goalId, sources, empty, picking, children }: { date: string; today: string; goalId: string; sources: SourceRow[]; empty: boolean; picking: Picking; children: React.ReactNode }) {
  const [adding, setAdding] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const name = formatDateHeading(date, today)
  return (
    <li className="rounded-control px-2 py-0.5 data-[drop-active]:bg-selected" data-drop-target={`${PLAN_DAY}${date}`} data-plan-day={date}>
      {/* An empty day stays a drop target, one quiet line; a mouse shows its + on hover (the touch screen always). */}
      <div className={`group flex items-center gap-2 ${empty ? 'min-h-7' : 'min-h-9'}`}>
        {/* A tick on hover (always on touch, and on every day once one is ticked); Shift ticks a run of days (goal-plan-days). */}
        <DayTick label={t('Tick {day}', { day: name })} checked={picking.ticked.has(date)} reveal={picking.ticked.size === 0}
          onTick={(range) => tickDay(goalId, date, range, picking.order)} data-plan-tick={date} />
        <span className={`min-w-0 flex-1 text-meta ${date === today ? 'font-semibold text-strong' : empty ? 'text-faint' : 'text-muted'}`}>{name}</span>
        <IconButton ref={anchor} icon="plus" size="sm" className="ui-reveal" label={t('Plan something on {day}', { day: name })} onClick={() => setAdding(true)} data-plan-add={date} />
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

function PlanItemRow({ item, days, today, goalId }: { item: PlanItem; days: string[]; today: string; goalId: string }) {
  const task = item.task
  const checkIn = useCheckIn(item)
  const [menu, setMenu] = useState(false)
  const done = item.status === 'kept' || (!!task.completed_at && !task.skipped)
  // A check-in completes as its own record (completePlanned): its series may stand past its day.
  const complete = () => completeItem(item, !done, checkIn, today)
  // A linked item has no Remove from plan: the link decides it (goal-plan-linked-items D7).
  const remove = !item.linked && onPlanOf(task, goalId) ? () => act(unplan(task.id, Date.now(), goalId).then((r) => { if (r) showUndoToast(r.label, r.entry?.id ?? null) })) : undefined
  const move = itemMove(item)
  return (
    // Right-click opens the row's menu (goal-plan-check-ins).
    <li className="group flex min-h-10 items-center gap-2 rounded-control hover:bg-hover" data-plan-item={task.id} data-plan-status={item.status} data-drag-id="goal-plan-item"
      onContextMenu={(e) => { e.preventDefault(); setMenu(true) }}
      onPointerDown={(e) => { if (move && !(e.target as HTMLElement).closest('button')) dragToPlan(e, task.title, move, remove) }}>
      <button type="button" onClick={complete} disabled={!task.completed_at && futureAvoid(checkIn, item, today)} aria-pressed={done} aria-label={checkIn ? checkInLabel(checkIn, task.title) : done ? t('{title}: done', { title: task.title }) : t('Complete {title}', { title: task.title })}
        className={checkIn ? 'flex h-6 w-6 shrink-0 items-center justify-center' : `flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${planTickTone(done, item.status === 'missed')} ${done ? '' : 'hover:text-faint'}`} data-plan-check data-plan-tick={checkIn ? undefined : item.status}>
        {checkIn ? <CheckInMarkView checkIn={checkIn} item={item} /> : <Icon name="check" size="xs" />}
      </button>
      <span className="flex min-w-0 flex-1 flex-col py-1">
        <span className={`min-w-0 truncate text-body ${done ? 'text-muted' : 'text-default'}`}>{task.title}</span>
        <CheckInNoteLine note={checkInNote(checkIn, task)} />
      </span>
      <PlanStatusWord item={item} checkIn={checkIn} />
      <ActionMenu label={t('Menu for {title}', { title: task.title })} title={task.title} trigger={<Icon name="ellipsis" size="sm" />} triggerClassName="ui-reveal" open={menu} onOpenChange={setMenu}
        groups={[...(checkIn ? [{ items: checkInItems(checkIn, item, today) }] : []), {
          items: [
            ...(move ? [{ id: 'move', kind: 'picker' as const, label: t('Move to…'), icon: 'calendar-days' as const, picker: {
              title: t('Move to'), source: days.filter((d) => d !== item.day).map((d) => ({ d })), getKey: (x: { d: string }) => x.d,
              getLabel: (x: { d: string }) => formatDateHeading(x.d, today), onPick: (x: { d: string }) => { move(x.d) },
            } }] : []),
            ...(item.linked ? [{ id: 'open', kind: 'action' as const, label: t('Open'), icon: 'external-link' as const, onSelect: () => openTaskPanel(task.series_id ?? task.id) }] : []),
            ...(remove ? [{ id: 'remove', kind: 'action' as const, label: t('Remove from plan'), icon: 'x' as const, onSelect: remove }] : []),
          ],
        }]} />
    </li>
  )
}
