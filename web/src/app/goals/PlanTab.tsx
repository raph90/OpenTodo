// The Plan tab of the Goals space (fork change goal-plan-tab): every goal's planned
// items for a day, a week or a month, by goal or by day, to do them and to see how
// each plan is kept. Built from the device's tasks with the goal plans' own rules.
import { Fragment, useEffect, useMemo, useState } from 'react'
import { createPersistedStore } from '../../lib/deviceStorage'
import { formatDateHeading, formatDateParts, formatDateRange, weekStartOf } from '../../lib/dates'
import { circleKey, periodDays, periodOf, periodWeeks, planGoals, planPeriod, stepPeriod, type PeriodGoal, type PeriodLength, type PeriodLinks, type PlanItem, type PlanPeriodView, type PlanRange } from '../../lib/goalPlan'
import type { LinkedPlan } from '../../lib/goalPlanLinks'
import { useGoalLinkRows, useProjectsOfEveryWorkspace } from '../../lib/localData'
import { t } from '../../lib/i18n'
import type { Goal, Task } from '../../lib/types'
import { ActionMenu, type ActionItem, Button, EmptyState, Icon, IconButton, ProgressRing, SegmentedControl } from '../../ui'
import { closePanel, openPanel, openTaskPanel, panelOccupant, usePanelOccupantKey } from '../panel'
import { createStore } from '../../lib/store'
import { navigate } from '../router'
import { dragToPlan, goalLinks, PLAN_DAY, usePlanContext } from './GoalPlan'
import { completeItem, dragOpens, itemMove, PeriodCircles, planDragPeriod, planLanded, SectorList, StartRow } from './planLinked'
import { GoalPlanPanel } from './GoalPlanPanel'
import { DayNoteHost } from '../habits/DayNoteDialog'
import { checkInItems, checkInLabel, CheckInMarkView, checkInNote, CheckInNoteLine, futureAvoid, PlanHabitsProvider, planTickTone, PlanStatusWord, useCheckIn } from './planCheckIn'

const LENGTHS = ['day', 'week', 'month'] as const
const storedLength = createPersistedStore<PeriodLength>('planTabLength', 'ot.plan-tab.length', {
  parse: (raw) => (LENGTHS as readonly string[]).includes(raw ?? '') ? raw as PeriodLength : 'week', serialize: (v) => v,
})
/** Weeks the user folded or opened in Month, by their first day; others follow the default. */
const storedFolds = createPersistedStore<Record<string, boolean>>('planTabFolds', 'ot.plan-tab.folds', {
  parse: (raw) => { try { const v = JSON.parse(raw ?? '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } },
  serialize: (v) => JSON.stringify(v),
})
/**
 * A week's fold choice, the latest last: past `keep` choices the least recently changed go,
 * never the one being made (PR 189 review).
 */
export function rememberFold(folds: Readonly<Record<string, boolean>>, week: string, open: boolean, keep = 40): Record<string, boolean> {
  const next: Record<string, boolean> = {}
  for (const [k, v] of Object.entries(folds)) if (k !== week) next[k] = v
  next[week] = open
  for (const k of Object.keys(next).slice(0, -keep)) delete next[k]
  return next
}

type Grouping = 'goal' | 'day'
const storedGrouping = createPersistedStore<Grouping>('planTabGrouping', 'ot.plan-tab.grouping', {
  parse: (raw) => raw === 'day' ? 'day' : 'goal', serialize: (v) => v,
})

function periodName(length: PeriodLength, from: string, to: string, today: string): string {
  if (length === 'day') return formatDateHeading(from, today)
  if (length === 'week') return formatDateRange(from, to, { day: 'numeric', month: 'short' })
  return formatDateParts(from, { month: 'long', year: 'numeric' })
}

/** "3 of 4 kept · 2 to go": what is counted, then what is still to come. */
function tallyText(kept: number, counted: number, pending: number): string {
  return [
    counted > 0 && t('{kept} of {counted} kept', { kept, counted }),
    pending > 0 && t('{n} to go', { n: pending }),
  ].filter(Boolean).join(' · ')
}

/** The tally with its pie of the kept share before it (goal-plan-pie), once anything is counted. */
function Tally({ kept, counted, pending }: { kept: number; counted: number; pending: number }) {
  const text = tallyText(kept, counted, pending)
  if (!text) return null
  return (
    <span className="inline-flex items-center gap-1.5">
      {counted > 0 && <ProgressRing value={kept / counted} size={12} pie />}
      {text}
    </span>
  )
}

export const PLAN_TAB_PANEL = 'plan-tab'

/** The header's Add to plan: opens the panel beside the tab, or closes it. */
export function usePlanTabPanel(): { open: boolean; toggle: () => void } {
  const open = usePanelOccupantKey() === PLAN_TAB_PANEL
  return { open, toggle: () => (open ? closePanel() : openPanel(PLAN_TAB_PANEL, () => <PlanTabPanel />)) }
}

/** The panel follows the tab's period: its keyboard days are the period's. */
const shownRange = createStore<PlanRange | null>('planTabRange', null)
function PlanTabPanel() {
  const range = shownRange.use()
  return <GoalPlanPanel days={range ? periodDays(range) : undefined} />
}

export function PlanTab({ goals, tasks, today }: { goals: readonly Goal[]; tasks: readonly Task[]; today: string }) {
  const length = storedLength.use()
  const grouping = storedGrouping.use()
  const [anchor, setAnchor] = useState(today)
  const ctx = usePlanContext(tasks, today)
  const weekOf = (iso: string) => weekStartOf(iso)
  const range = periodOf(length, anchor, weekOf)
  const current = periodOf(length, today, weekOf)
  useEffect(() => { shownRange.set(range) }, [range.from, range.to]) // eslint-disable-line react-hooks/exhaustive-deps
  // Another Goals tab keeps the address /goals: the panel leaves with the tab (PR 189 review).
  useEffect(() => () => { const o = panelOccupant(); if (o?.kind === 'custom' && o.key === PLAN_TAB_PANEL) closePanel() }, [])
  const planned = useMemo(() => goals.filter((g) => g.target_date), [goals])
  const ids = useMemo(() => planned.map((g) => g.id), [planned])
  // What each goal's links put on its plan (goal-plan-linked-items), the same as on the goal's page.
  const goalLinkRows = useGoalLinkRows()
  const projects = useProjectsOfEveryWorkspace()
  const links = useMemo((): PeriodLinks => {
    const byGoal = new Map<string, LinkedPlan>()
    for (const g of planned) { const l = goalLinks(g, goalLinkRows, tasks, projects, ctx); if (l) byGoal.set(g.id, l) }
    return { byGoal, weekStartOf: (iso) => weekStartOf(iso) }
  }, [planned, goalLinkRows, tasks, projects, ctx])
  // Month takes the circles and sector tasks of the weeks it cuts as well, as its weeks do (PR 203 review).
  const view = useMemo(() => planPeriod(range, ids, tasks, ctx, links, length === 'month' ? { from: periodOf('week', range.from, weekOf).from, to: periodOf('week', range.to, weekOf).to } : range), [range.from, range.to, ids, tasks, ctx, links, length]) // eslint-disable-line react-hooks/exhaustive-deps
  const names = useMemo(() => new Map(planned.map((g) => [g.id, g.title])), [planned])
  // While Add to plan is open every day is a place to drop on, so the period shows by day.
  const planning = usePanelOccupantKey() === PLAN_TAB_PANEL
  // While a circle or sector task drags, the period shows every day of its weeks to drop on, as while planning.
  const drag = planDragPeriod.use()
  const byDay = planning || !!drag || length === 'day' || grouping === 'day'
  const summary = tallyText(view.kept, view.counted, view.pending)
  const rangeDays = periodDays(range)
  // A month reads week by week (goal-plan-tab D2).
  const blocks = length === 'month' ? periodWeeks(range, weekOf) : [range]
  // Past weeks of this month start folded; this week, later ones and other months' start open.
  const folds = storedFolds.use()
  const folded = (b: PlanRange) => !(folds[b.from] ?? !(range.from <= today && today <= range.to && b.to < today))
  // While Add to plan is open every week is open, so every day takes a drop; the folds stay as chosen.
  // While a circle or sector task drags, the weeks of its period open too.
  const isOpen = (b: PlanRange) => planning || dragOpens(drag, b.from, b.to) || !folded(b)
  const flip = (b: PlanRange) => {
    storedFolds.set(rememberFold(folds, b.from, folded(b)))
  }
  // The week a drag landed in opens in the stored folds, once.
  const landed = planLanded.use()
  useEffect(() => {
    if (!landed) return
    const b = blocks.find((x) => x.from <= landed && landed <= x.to)
    if (b && folded(b)) storedFolds.set(rememberFold(folds, b.from, true))
    planLanded.set(null)
  }, [landed]) // eslint-disable-line react-hooks/exhaustive-deps

  const row = (i: PlanItem, note?: string) => i.start
    ? <StartRow key={`start:${i.task.id}:${i.day}`} item={i} className="px-2" note={note} />
    : <PlanRow key={`${i.task.id}:${i.day}`} item={i} today={today} names={names} days={rangeDays} note={note} />
  const extras = (g: PeriodGoal, seen?: Set<string>, only?: 'week' | 'month') => {
    // By day, a habit's circle or a sector task on two goals' plans shows once.
    const keep = <T,>(xs: T[], key: (x: T) => string) => seen ? xs.filter((x) => !seen.has(key(x)) && !!seen.add(key(x))) : xs
    // In Month, the month's circles and sector tasks go above its weeks and each week's under it (PR 202 review).
    const circles = keep(g.circles.filter((c) => !only || c.period === only), (c) => `c:${circleKey(c)}`)
    const sector = keep(g.sector.filter((x) => !only || (x.key.length === 10) === (only === 'week')), (x) => `s:${x.task.id}`)
    return <Fragment key={`x:${g.goalId}`}><PeriodCircles circles={circles} goalId={g.goalId} days={rangeDays} today={today} /><SectorList items={sector} days={rangeDays} today={today} /></Fragment>
  }
  const dayList = (block: PlanRange, v: PlanPeriodView, only?: 'week') => {
    const items = new Map(v.days.map((d) => [d.date, d.items]))
    const dates = planning || dragOpens(drag, block.from, block.to) ? periodDays(block) : v.days.map((d) => d.date)
    const seen = new Set<string>()
    return [...v.goals.map((g) => extras(g, seen, only)), ...dates.map((date) => {
      const list = items.get(date) ?? []
      return (
        <section key={date} className={`rounded-control data-[drop-active]:bg-selected ${list.length ? 'mb-4' : 'mb-1'}`} data-drop-target={`${PLAN_DAY}${date}`} data-plan-day={date}>
          <h4 className={`px-2 text-meta ${list.length ? 'border-b border-default pb-2 font-medium' : 'py-1'} ${date === today ? 'font-semibold text-strong' : list.length ? 'text-muted' : 'text-faint'}`}>{formatDateHeading(date, today)}</h4>
          {list.length > 0 && <ul>{list.map((i) => row(i, i.linked ? undefined : goalNames(i.task, names)))}</ul>}
        </section>
      )
    })]
  }
  const goalList = (v: PlanPeriodView, only?: 'week') => v.goals.map((g) => (
    <section key={g.goalId} className="mb-4" data-plan-goal={g.goalId}>
      <h4 className="mb-1 flex items-baseline gap-3 border-b border-default px-2 pb-2">
        <button type="button" className="min-w-0 truncate text-body font-medium text-strong hover:underline" onClick={() => navigate({ view: 'goals', id: g.goalId })}>{names.get(g.goalId)}</button>
        <span className="ms-auto shrink-0 text-meta tabular-nums text-muted" data-plan-goal-tally><Tally kept={g.kept} counted={g.counted} pending={g.pending} /></span>
      </h4>
      {extras(g, undefined, only)}
      <ul>{g.items.map((i) => row(i, dayName(i.day!, length, today)))}</ul>
    </section>
  ))

  return (
    <PlanHabitsProvider tasks={tasks}>
    <div data-plan-tab>
      {/* A phone: the period on its own row, its name centred, and the two switches sharing the row under it. */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-2">
        <div className="flex min-w-0 items-center gap-1 sm:gap-2">
          <IconButton icon="chevron-left" label={t('Previous')} className="rtl:-scale-x-100" onClick={() => setAnchor(stepPeriod(length, range.from, -1, weekOf))} data-plan-prev />
          <h2 className="min-w-0 flex-1 truncate text-center text-body font-medium text-strong sm:flex-none" data-plan-period>{periodName(length, range.from, range.to, today)}</h2>
          <IconButton icon="chevron-right" label={t('Next')} className="rtl:-scale-x-100" onClick={() => setAnchor(stepPeriod(length, range.from, 1, weekOf))} data-plan-next />
          {range.from !== current.from && <Button size="sm" variant="ghost" onClick={() => setAnchor(today)} data-plan-today>{t('Today')}</Button>}
        </div>
        <div className="flex items-center gap-2 sm:ms-auto">
          {length !== 'day' && !planning && <SegmentedControl label={t('Group by')} value={grouping} onChange={storedGrouping.set} className="max-sm:flex-2"
            options={[{ id: 'goal', label: t('By goal') }, { id: 'day', label: t('By day') }]} data-plan-grouping />}
          <SegmentedControl label={t('Period')} value={length} onChange={storedLength.set} className="max-sm:flex-3"
            options={[{ id: 'day', label: t('Day') }, { id: 'week', label: t('Week') }, { id: 'month', label: t('Month') }]} data-plan-length />
        </div>
      </div>
      {view.total === 0 && !planning
        ? <EmptyState title={t('Nothing planned')} />
        : <>
          {summary && <p className="mb-4 px-2 text-meta tabular-nums text-muted" data-plan-summary><Tally kept={view.kept} counted={view.counted} pending={view.pending} /></p>}
          {/* A month's circles and sector tasks, whose periods no week holds, once above its weeks (PR 202 review). */}
          {blocks.length > 1 && <div data-plan-month-extras>{(() => { const seen = new Set<string>(); return view.goals.map((g) => extras(g, byDay ? seen : undefined, 'month')) })()}</div>}
          {blocks.map((block) => {
            // A week of Month holds its whole week's circles and sector tasks, also where the month cuts it.
            const v = blocks.length === 1 ? view : planPeriod(block, ids, tasks, ctx, links, periodOf('week', block.from, weekOf))
            if (!planning && !dragOpens(drag, block.from, block.to) && v.total === 0) return null
            if (blocks.length === 1) return <Fragment key={block.from}>{byDay ? dayList(block, v) : goalList(v)}</Fragment>
            const open = isOpen(block)
            return (
              <section key={block.from} className={open ? 'mb-6' : 'mb-2'} data-plan-week={block.from}>
                <h3>
                  <button type="button" aria-expanded={open} disabled={planning} onClick={() => flip(block)} data-plan-fold={block.from}
                    className="flex min-h-9 w-full items-center gap-2 rounded-control bg-sunken px-2 py-1.5 text-start text-meta font-semibold text-strong hover:bg-hover">
                    <Icon name={open ? 'chevron-down' : 'chevron-right'} size="sm" className="shrink-0 text-muted rtl:-scale-x-100" />
                    {formatDateRange(block.from, block.to, { day: 'numeric', month: 'short' })}
                    <span className="ms-auto font-normal tabular-nums text-muted" data-plan-week-tally><Tally kept={v.kept} counted={v.counted} pending={v.pending} /></span>
                  </button>
                </h3>
                {open && <div className="mt-2">{byDay ? dayList(block, v, 'week') : goalList(v, 'week')}</div>}
              </section>
            )
          })}
        </>}
      <DayNoteHost />
    </div>
    </PlanHabitsProvider>
  )
}

const goalNames = (task: Task, names: ReadonlyMap<string, string>) =>
  t('For {goals}', { goals: planGoals(task).flatMap((g) => names.get(g) ?? []).join(', ') })

function dayName(day: string, length: PeriodLength, today: string): string {
  if (day === today) return t('Today')
  return formatDateParts(day, length === 'week' ? { weekday: 'long' } : { weekday: 'short', day: 'numeric' })
}

function PlanRow({ item, today, names, note, days }: { item: PlanItem; today: string; names: ReadonlyMap<string, string>; note?: string; days: readonly string[] }) {
  const task = item.task
  const checkIn = useCheckIn(item)
  const [menu, setMenu] = useState(false)
  const done = item.status === 'kept' || (!!task.completed_at && !task.skipped)
  const complete = () => completeItem(item, !done, checkIn, today)
  const move = itemMove(item)
  const items: ActionItem[] = [
    ...(move && item.status === 'missed' && item.day !== today ? [{ id: 'today', kind: 'action', label: t('Move to today'), icon: 'calendar-check', onSelect: () => move(today) } satisfies ActionItem] : []),
    // The keyboard's way to do what a drag onto another day does.
    ...(move ? [{ id: 'move', kind: 'picker', label: t('Move to…'), icon: 'calendar-days', picker: {
      title: t('Move to'), source: days.filter((d) => d !== item.day).map((d) => ({ d })), getKey: (x: { d: string }) => x.d,
      getLabel: (x: { d: string }) => formatDateHeading(x.d, today), onPick: (x: { d: string }) => { move(x.d) },
    } } satisfies ActionItem] : []),
    ...planGoals(task).filter((g) => names.has(g)).map((g) => ({ id: `goal:${g}`, kind: 'action', label: t('Open {name}', { name: names.get(g)! }), icon: 'flag', onSelect: () => navigate({ view: 'goals', id: g }) }) satisfies ActionItem),
  ]
  return (
    // Right-click opens the row's menu (goal-plan-check-ins).
    <li className="group flex min-h-11 items-center gap-1 rounded-control px-2 hover:bg-hover" data-plan-item={task.id} data-plan-status={item.status} data-drag-id="plan-tab-item"
      onContextMenu={(e) => { e.preventDefault(); setMenu(true) }}
      onPointerDown={(e) => { if (move && !(e.target as HTMLElement).closest('[data-plan-check],[aria-haspopup]')) dragToPlan(e, task.title, move) }}>
      <button type="button" onClick={complete} disabled={!task.completed_at && futureAvoid(checkIn, item, today)} aria-pressed={done} aria-label={checkIn ? checkInLabel(checkIn, task.title) : done ? t('{title}: done', { title: task.title }) : t('Complete {title}', { title: task.title })}
        className="group/tick -ms-2 flex size-10 shrink-0 items-center justify-center pointer-coarse:size-11" data-plan-check>
        {/* The tap area is the row's height; the circle keeps a tick's size. A habit's check-in shows its day's mark (goal-plan-check-ins). */}
        {checkIn ? <CheckInMarkView checkIn={checkIn} item={item} /> : (
          <span className={`flex size-6 items-center justify-center rounded-full border ${planTickTone(done, item.status === 'missed')} ${done ? '' : 'group-hover/tick:text-faint'}`} data-plan-tick={item.status}>
            <Icon name="check" size="xs" />
          </span>
        )}
      </button>
      <button type="button" className="flex min-w-0 flex-1 flex-col py-2 text-start" onClick={() => openTaskPanel(item.standIn ? task.series_id! : task.id)}>
        <span className={`min-w-0 break-words text-body ${done ? 'text-muted' : 'text-default'}`}>{task.title}</span>
        {note && <span className="text-meta text-muted" data-plan-note>{note}</span>}
        <CheckInNoteLine note={checkInNote(checkIn, task)} />
      </button>
      <PlanStatusWord item={item} checkIn={checkIn} />
      <ActionMenu label={t('Menu for {title}', { title: task.title })} title={task.title} trigger={<Icon name="ellipsis" size="sm" />} triggerClassName="ui-reveal" open={menu} onOpenChange={setMenu}
        groups={[...(checkIn ? [{ items: checkInItems(checkIn, item, today) }] : []), { items }]} />
    </li>
  )
}
