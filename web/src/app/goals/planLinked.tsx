// What a goal's links put on its plan (fork change goal-plan-linked-items), shared by a
// goal's plan and the Plan tab: a task's start row, a habit's circles for a week or a
// month, and a period's "From this time sector" tasks. Dragging a circle onto a day plans
// that day's check-in; dragging a sector task onto a day sets its due date.
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { addDaysISO, formatDateHeading, formatDateParts } from '../../lib/dates'
import type { PeriodGoal, PlanItem, PlanRange } from '../../lib/goalPlan'
import { pieceOn, type PlanCircle, type SectorItem } from '../../lib/goalPlanLinks'
import { completePlanned, movePlanned, planOnDays, setLinkedDay, setTaskDay } from '../../lib/goalPlanActions'
import { isAvoidHabit } from '../../lib/habits'
import { t } from '../../lib/i18n'
import { monthEnd } from '../../lib/month'
import { isOccurrenceRecord } from '../../lib/recurring'
import { createStore } from '../../lib/store'
import type { Task } from '../../lib/types'
import { ActionMenu, ComboboxPanel, Icon, Popover } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { DayMark } from '../habits/DayMark'
import { habitHue } from '../habits/habitText'
import { undoKeepingActivities } from '../habits/habitUndo'
import { openTaskPanel } from '../panel'
import type { CheckIn } from './planCheckIn'
import { checkInActivitiesOf, planTickTone } from './planCheckIn'
import { beginDrag, swallowNextClick } from '../../lib/dnd'

const PLAN_DAY = 'plan-day:'

type Result = { label: string; entry?: { id: string } | null } | null
const toast = (r: Result) => { if (r) showUndoToast(r.label, r.entry?.id ?? null) }

/** The period whose days a circle or sector task is being dragged onto: its folded weeks open meanwhile. */
export const planDragPeriod = createStore<PlanRange | null>('goalPlanDragPeriod', null)

/** Where a drag just landed: the day, and the task (or habit) it moved; the plan showing it opens there, then clears it. */
export interface PlanLanding { date: string; taskId?: string }
export const planLanded = createStore<PlanLanding | null>('goalPlanLanded', null)

/** What a landing watches for: a record's series (a moved check-in writes another record of it), else the task itself (PR 227 review). */
export const landingKey = (task: Pick<Task, 'id' | 'series_id'>) => task.series_id ?? task.id

/**
 * The goals that show a drop on its day: a row of the moved task or a record of its habit, or the
 * habit's circle placed there. Only these reopen, so a sync of anything else opens nothing (PR 227 review).
 */
export function goalsShowingDrop(goals: readonly PeriodGoal[], drop: PlanLanding): string[] {
  const key = drop.taskId
  if (!key) return []
  return goals.filter((g) => g.items.some((i) => i.day === drop.date && (i.task.id === key || landingKey(i.task) === key))
    || g.circles.some((c) => c.day === drop.date && (c.series.id === key || pieceOn(c, drop.date) === key))).map((g) => g.goalId)
}

/** Whether a week overlaps the period being dragged onto. */
export const dragOpens = (drag: PlanRange | null, from: string, to: string) => !!drag && drag.from <= to && from <= drag.to

/** Drag onto a day of `period`, whose weeks (and the Plan tab's days) open while it drags. */
export function dragOnto(e: ReactPointerEvent, label: string, period: PlanRange, onDay: (date: string) => void, taskId?: string | ((date: string) => string)) {
  if (e.button !== 0) return
  let dropped: string | null = null
  beginDrag(e.nativeEvent, {
    label,
    onStart: () => planDragPeriod.set(period),
    // The week it lands in is opened in the plan's own folds, so what was dropped is seen on its day.
    onEnd: () => { planDragPeriod.set(null); if (dropped) planLanded.set({ date: dropped, taskId: typeof taskId === 'function' ? taskId(dropped) : taskId }) },
    onDrop: (target) => {
      swallowNextClick()
      if (!target.startsWith(PLAN_DAY)) return
      dropped = target.slice(PLAN_DAY.length)
      onDay(dropped)
    },
  })
}

/** A sector task's period: its week, its month, or its quarter's three months from the key's month. */
function sectorPeriod(s: SectorItem): PlanRange {
  if (s.key.length === 10) return { from: s.key, to: addDaysISO(s.key, 6) }
  const from = `${s.key}-01`
  if (!s.quarter) return { from, to: monthEnd(from) }
  const end = Math.ceil(Number(s.key.slice(5, 7)) / 3) * 3
  return { from, to: monthEnd(`${s.key.slice(0, 4)}-${String(end).padStart(2, '0')}-01`) }
}

/** Tick or untick an item: a linked habit's day without a record is written as Habits writes it. */
export function completeItem(item: PlanItem, done: boolean, checkIn: CheckIn | null, today: string): void {
  // Unticking a check-in keeps its activities, and the toast offers to remove them (checkin-activities).
  const keeping = async (run: () => Promise<Result>, ends: boolean) => {
    const tied = ends && checkIn ? await checkInActivitiesOf(item, checkIn, item.day ?? item.task.occurrence_date ?? today) : null
    const r = await run()
    if (r) await undoKeepingActivities(r.label, r.entry?.id ?? null, tied)
  }
  if (item.standIn && checkIn && item.day) {
    const choice = isAvoidHabit(checkIn.series) ? 'slipped' : done ? 'done' : 'clear'
    act(keeping(() => setLinkedDay(checkIn.series.id, item.day!, choice, today), choice !== 'done'))
    return
  }
  act(keeping(() => completePlanned(item.task.id, { done }), !done))
}

/**
 * How an item moves to another day, or undefined when it cannot: a planned item as the plan
 * moves it, a linked task by its due date, and a linked habit's day and a start row not at all.
 */
export function itemMove(item: PlanItem): ((date: string) => void) | undefined {
  if (item.start) return undefined
  if (item.linked) {
    if (item.standIn || isOccurrenceRecord(item.task)) return undefined
    return (date) => act(setTaskDay(item.task.id, date).then(toast))
  }
  return (date) => act(movePlanned(item.task.id, date).then(toast))
}

/** A linked task's start date: a start icon where the tick would be, opening the task; never counted. */
export function StartRow({ item, className = '', note }: { item: PlanItem; className?: string; note?: string }) {
  return (
    <li className={`flex items-center ${className}`} data-plan-start={item.task.id}>
      <button type="button" className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-control text-start hover:bg-hover" onClick={() => openTaskPanel(item.task.id)}>
        <span className="flex size-6 shrink-0 items-center justify-center text-muted"><Icon name="play" size="xs" /></span>
        <span className="flex min-w-0 flex-col py-1">
          <span className="min-w-0 truncate text-body text-default">{t('{title} starts', { title: item.task.title })}</span>
          {note && <span className="min-w-0 truncate text-meta text-muted" data-plan-note>{note}</span>}
        </span>
      </button>
    </li>
  )
}

/** The letter under a circle: the weekday of a week's check-in, the day of the month of a month's. */
const circleDay = (c: PlanCircle) => c.day && (c.period === 'week' ? formatDateParts(c.day, { weekday: 'narrow' }) : formatDateParts(c.day, { day: 'numeric' }))

/** Each linked habit's circles for a week or a month, one line per habit. */
export function PeriodCircles({ circles, goalId, days, today }: { circles: readonly PlanCircle[]; goalId: string; days: readonly string[]; today: string }) {
  if (!circles.length) return null
  const bySeries = new Map<string, PlanCircle[]>()
  for (const c of circles) { const k = c.lineage[0]?.id ?? c.series.id; bySeries.set(k, [...(bySeries.get(k) ?? []), c]) }
  return (
    <ul className="mb-1 flex flex-col gap-1 px-2" data-plan-circles>
      {[...bySeries.values()].map((list) => (
        // The circles wrap under the title when they do not fit beside it: a month can ask for 31 (PR 202 review).
        <li key={list[0].series.id} className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 py-1" data-plan-circle-habit={list[0].series.id}>
          <span className="min-w-32 flex-1 truncate text-body text-default">{list[0].series.title}</span>
          <span className="flex min-w-0 flex-wrap items-start gap-1.5" data-hue={habitHue(list[0].series)}>
            {list.map((c) => <Circle key={`${c.from}:${c.index}`} circle={c} goalId={goalId} days={days.filter((d) => c.from <= d && d <= c.to)} today={today} />)}
          </span>
        </li>
      ))}
    </ul>
  )
}

function Circle({ circle: c, goalId, days, today }: { circle: PlanCircle; goalId: string; days: readonly string[]; today: string }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const title = c.series.title
  const letter = circleDay(c)
  const state = c.filled ? 'done' : c.status === 'missed' ? 'missed' : 'pending'
  const mark = (
    <span className="flex flex-col items-center gap-0.5">
      <DayMark state={state} later={false} size="sm" />
      <span className="h-4 text-hint text-muted">{letter}</span>
    </span>
  )
  const label = c.filled ? t('{title}: done on {day}', { title, day: formatDateHeading(c.day!, today) })
    : c.day ? t('{title}: planned on {day}', { title, day: formatDateHeading(c.day, today) })
      : c.status === 'missed' ? t('{title}: missed', { title }) : t('Plan {title} on a day', { title })
  // A filled or placed circle says what it holds; an empty one takes a day, by drag or from its list.
  if (c.filled || c.day || c.status === 'missed' || !days.length) return <span role="img" aria-label={label} data-plan-circle={c.status} data-plan-circle-day={c.day ?? undefined}>{mark}</span>
  const plan = (date: string) => { if (days.includes(date)) act(planOnDays(goalId, { kind: 'habit', id: pieceOn(c, date) }, [date]).then(toast)) }
  return (
    <>
      <button ref={anchor} type="button" aria-label={label} className="rounded-full" data-plan-circle="empty" data-drag-id="goal-plan-circle"
        onClick={() => setOpen(true)} onPointerDown={(e) => dragOnto(e, title, { from: c.from, to: c.to }, plan, (date) => pieceOn(c, date))}>
        {mark}
      </button>
      <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label={t('Plan {title} on', { title })} width="sm:w-64">
        <ComboboxPanel label={t('Plan {title} on', { title })} placeholder={t('Find a day…')} source={days.map((d) => ({ d }))}
          getKey={(x) => x.d} getLabel={(x) => formatDateHeading(x.d, today)} onPick={(x) => { setOpen(false); plan(x.d) }} />
      </Popover>
    </>
  )
}

/** A week's or a month's tasks from its time sector, under its heading: each drags onto a day. */
export function SectorList({ items, days, today }: { items: readonly SectorItem[]; days: readonly string[]; today: string }) {
  if (!items.length) return null
  return (
    <div className="mb-2 px-2" data-plan-sector>
      <h4 className="flex min-h-7 items-center text-meta font-medium text-muted">{t('From this time sector')}</h4>
      <ul>{items.map((s) => <SectorRow key={s.task.id} item={s} days={days} today={today} />)}</ul>
    </div>
  )
}

function SectorRow({ item, days: all, today }: { item: SectorItem; days: readonly string[]; today: string }) {
  const task = item.task
  const period = sectorPeriod(item)
  const days = all.filter((d) => period.from <= d && d <= period.to)
  const [menu, setMenu] = useState(false)
  const done = !!task.completed_at
  const move = (date: string) => act(setTaskDay(task.id, date).then(toast))
  return (
    <li className="group flex min-h-10 items-center gap-2 rounded-control hover:bg-hover" data-plan-sector-item={task.id} data-plan-status={item.status} data-drag-id="goal-plan-sector"
      onContextMenu={(e) => { e.preventDefault(); setMenu(true) }}
      onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('button')) dragOnto(e, task.title, period, move, task.id) }}>
      <button type="button" onClick={() => act(completePlanned(task.id, { done: !done }).then(toast))} aria-pressed={done}
        aria-label={done ? t('{title}: done', { title: task.title }) : t('Complete {title}', { title: task.title })}
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${planTickTone(done, item.status === 'missed')}`} data-plan-tick={item.status}>
        <Icon name="check" size="xs" />
      </button>
      <span className={`min-w-0 flex-1 truncate text-body ${done ? 'text-muted' : 'text-default'}`}>{task.title}</span>
      {item.quarter && <span className="shrink-0 text-meta tabular-nums text-muted" data-plan-quarter>{t('Q{n}', { n: item.quarter })}</span>}
      <ActionMenu label={t('Menu for {title}', { title: task.title })} title={task.title} trigger={<Icon name="ellipsis" size="sm" />} triggerClassName="ui-reveal" open={menu} onOpenChange={setMenu}
        groups={[{ items: [
          { id: 'move', kind: 'picker', label: t('Move to…'), icon: 'calendar-days', picker: {
            title: t('Move to'), source: days.map((d) => ({ d })), getKey: (x: { d: string }) => x.d,
            getLabel: (x: { d: string }) => formatDateHeading(x.d, today), onPick: (x: { d: string }) => { move(x.d) },
          } },
          { id: 'open', kind: 'action', label: t('Open'), icon: 'external-link', onSelect: () => openTaskPanel(task.id) },
        ] }]} />
    </li>
  )
}
