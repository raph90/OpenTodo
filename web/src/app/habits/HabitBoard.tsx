// The week board of the Habits screen from 640 px (OpenSpec change habits-board, design
// D1 and D2): a column per day of the last seven, a row per habit with its title and
// facts, a mark per day to tick, its streak and its menu, in the groups of the part of
// the day. Today's mark checks in as the check button does; an earlier day's mark sets
// or clears that day; every write is the one the rows and the habit's page make.
import { useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { dayKey, editableDay, habitGoal, habitStats, habitTarget, isAvoidHabit, measureUnit, shownState, type DayCell, type HabitOptions } from '../../lib/habits'
import { hasInstances } from '../../lib/habitTimes'
import { beginDrag } from '../../lib/dnd'
import { noteDatesOf } from '../../lib/habitNotes'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { weekdayLabel } from '../../lib/dates'
import { Icon, Tooltip, type HueName, ActionMenu, type ActionItem } from '../../ui'
import { act } from '../actionError'
import { openSetAmount } from './amountStore'
import { CheckInNote } from './CheckInNote'
import { DayMark } from './DayMark'
import { dayMenuItems } from './DayMenu'
import { openDayNote } from './dayNoteStore'
import { habitActionItems, habitMoveItems, habitMoveKey, type HabitPlace, checkInItems, checkStateOf, onCheck, openHabit, threadDaysOf, type CheckState } from './HabitRow'
import { cardMeasureText, threadDayLabel } from './habitText'
import { checkInInstanceWithUndo, checkInWithUndo, pickDay } from './habitUndo'
import { GROUP_TITLE, type HabitGroup, type HabitMove, type InstancesView } from './useHabitsModel'
import { DoneToday } from './DoneToday'
import { HabitTile, tileTitle } from './HabitTile'
import { habitTrends } from '../../lib/trends'
import { TrendChange } from '../TrendChange'

/** Where a dragged row would land: before or after a row of the same part. */
type RowDrop = { id: string; zone: 'before' | 'after' } | null

/** The index in `part` a row dropped before or after `drop.id` takes once lifted out of its place. */
export function dropIndex(part: readonly string[], id: string, drop: NonNullable<RowDrop>): number {
  const from = part.indexOf(id)
  let to = part.indexOf(drop.id) + (drop.zone === 'after' ? 1 : 0)
  if (from < to) to -= 1
  return to
}

/** A card's columns (fork: habits-cards): the icon tile, the habit, its menu (shown on hover), six earlier days, today's ring at the end. */
// Compact when the board is narrower than 44 rem (a tablet with the sidebar open), full from there (a container query).
const COLS = 'grid grid-cols-[2.5rem_minmax(6rem,1fr)_2.25rem_repeat(6,2rem)_3rem] @[44rem]:grid-cols-[2.5rem_minmax(10rem,1fr)_2.75rem_repeat(6,2.5rem)_3.5rem] items-center gap-x-1.5'

function Header({ days, today }: { days: readonly string[]; today: string }) {
  return (
    <div className={`${COLS} sticky top-0 z-1 bg-surface px-3 pb-1 pt-2`} aria-hidden="true" data-board-head>
      <span />
      <span />
      <span />
      {days.map((d) => (
        <span key={d} className={`flex flex-col items-center leading-tight ${d === today ? 'text-accent' : 'text-muted'}`} data-board-day={d}>
          <span className="text-hint">{weekdayLabel(d)}</span>
          <span className={`text-meta tabular-nums ${d === today ? 'font-semibold' : ''}`}>{Number(d.slice(8))}</span>
        </span>
      ))}
    </div>
  )
}

/**
 * One day of one habit: a toggle where the day can change, a quiet dot where the habit does not repeat.
 * A habit made of instances and due today (`instances`) fills a partly done day by its share; today's mark and menu act on the next instance (habit-times D6).
 */
function Day({ series, cell, today, check, goal, unit, note, instances }: { series: Task; cell: DayCell; today: string; check: CheckState; goal: number; unit?: string; note: boolean; instances: boolean }) {
  const isToday = cell.date === today
  const key = dayKey(cell)
  const later = isToday && check === 'later'
  // An overdue habit's today reads due and checks in; its open earlier days read missed (overdue-habit-past-days).
  const state = shownState(cell, today)
  const ref = useRef<HTMLButtonElement>(null)
  const [menu, setMenu] = useState(false)
  const name = threadDayLabel(cell.date, state, note, goal && cell.amount ? { amount: cell.amount, goal, unit } : undefined, cell.share)
  const kept = cell.state === 'done' || cell.state === 'tiny'
  // A times-per-week habit offers today and every earlier day (fork: target-habit-log).
  const target = !!habitTarget(series)
  const active = isToday || editableDay(cell, today, target)
  if (!key || !active || (isToday && !target && (state === 'blank' || state === 'upcoming') && !later)) {
    return <span role="img" aria-label={name} data-board-cell={cell.date} data-state={cell.state} className="flex justify-center"><span className="h-1.5 w-1.5 rounded-full bg-(--border-color-strong)" /></span>
  }
  const share = goal > 0 ? Math.min(1, (cell.amount ?? 0) / goal) : cell.share && !kept ? cell.share.done / cell.share.total : undefined
  const next = isToday && instances && check === 'due'
  const avoid = isAvoidHabit(series)
  const tap = () => {
    if (next) return act(checkInInstanceWithUndo(series.id, null))
    if (isToday) return act(onCheck(series, check, today))
    if (goal > 0) return openSetAmount(series.id, cell.date)
    if (avoid) return act(pickDay(series.id, key, kept ? 'slipped' : 'clear'))
    act(pickDay(series.id, key, kept ? 'clear' : 'done'))
  }
  // Right-click (a long press on touch): today's check-in menu, or an earlier day's Done / Tiny / Skipped / Clear (fork: habit-board-menu).
  // Today also offers Note… once the day has a record (any day of a target habit); Skip this day comes with the check-in menu (habit-skip-fixes).
  const recorded = kept || cell.state === 'skipped' || cell.state === 'failed' || cell.state === 'slipped' || cell.state === 'partial'
  const todayExtra: ActionItem[] = [
    ...(recorded || target ? [{ kind: 'action' as const, id: 'note', label: t('Note…'), icon: 'pencil' as const, onSelect: () => openDayNote(series.id, today, 'today') }] : []),
  ]
  const items = isToday ? [...checkInItems(series, check, today, { instances }), ...todayExtra]
    : goal > 0 ? [] : dayMenuItems(cell, (c) => act(pickDay(series.id, key, c)), () => openDayNote(series.id, cell), undefined, avoid)
  const onMenu = (e: MouseEvent) => {
    if (!items.length) return
    e.preventDefault()
    setMenu(true)
  }
  return (
    <>
    <button ref={ref} type="button" onClick={tap} onContextMenu={onMenu} aria-label={name} aria-pressed={goal > 0 ? undefined : kept} tabIndex={isToday ? 0 : -1}
      data-board-cell={cell.date} data-state={state} data-check-in={isToday ? series.id : undefined} data-kept={kept || undefined}
      className={`touch-target relative flex items-center justify-center justify-self-center rounded-full hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus dark:hover:bg-raised ${isToday ? 'h-12 w-12' : 'h-8 w-8 @[44rem]:h-10 @[44rem]:w-10'}`}>
      {/* Today is the card's big ring; the days before it, smaller (fork: habits-cards). */}
      {/* Failed today moves the habit on, yet today still shows its cross (habit-failed). */}
      <DayMark state={later && cell.state !== 'failed' ? 'pending' : state} later={later && cell.state !== 'failed'} share={share} size={isToday ? 'xl' : 'md'} />
      {note && <span aria-hidden className="absolute bottom-1 h-1 w-1 rounded-full bg-accent" data-note-mark={cell.date} />}
    </button>
    {menu && <ActionMenu label={name} title={name} groups={[{ items }]} headless open onOpenChange={setMenu} anchor={ref} align="start" width="sm:w-56" />}
    </>
  )
}

function BoardRow({ series, rows, today, opts, hue, instances, group, place, drop, onDrag }: {
  series: Task; rows: readonly Task[]; today: string; opts?: HabitOptions; hue: HueName; instances?: InstancesView
  group?: HabitGroup; place?: HabitPlace; drop?: RowDrop; onDrag?: (e: ReactPointerEvent, series: Task) => void
}) {
  const title = series.title || t('Untitled')
  const days = useMemo(() => threadDaysOf(series, rows, today, opts, instances), [series, rows, today, opts, instances])
  const stats = useMemo(() => habitStats(series, rows, today, opts), [series, rows, today, opts])
  const notes = useMemo(() => noteDatesOf(series, rows), [series, rows])
  const check = checkStateOf(series, rows, today, opts)
  // Only a habit due today acts on today's next instance; one due later checks in early, as before.
  const multi = check === 'due' && !!instances && hasInstances(series, instances.timesOf(series))
  const goal = habitGoal(series)
  const facts = [series.habit_anchor, cardMeasureText(stats, series.habit_unit)].filter(Boolean).join(' · ')
  const trend = habitTrends(series, rows, today, opts).week
  const streak = stats?.current ?? 0
  const items = habitActionItems(series, check, today, multi)
  const moves = habitMoveItems(series.id, place)
  // Space checks in (Shift for the tiny version) and Enter opens the habit, as on the rows (habits-home D9).
  const onKey = (e: KeyboardEvent<HTMLLIElement>) => {
    if (e.target !== e.currentTarget) return
    if (habitMoveKey(e, series.id, place)) return
    if (e.key === 'Enter') { e.preventDefault(); openHabit(series.id); return }
    if (e.key !== ' ') return
    e.preventDefault()
    if (isAvoidHabit(series)) { act(onCheck(series, check, today)); return }
    if (check === 'kept' && e.shiftKey) return
    // A habit made of instances checks in the next one (habit-times D6).
    if (multi) return act(checkInInstanceWithUndo(series.id, null, e.shiftKey))
    act(check === 'kept' || !e.shiftKey ? onCheck(series, check, today) : checkInWithUndo(series.id, true))
  }
  return (
    <li tabIndex={0} onKeyDown={onKey} data-hue={hue} data-habit-row={series.id} data-board-row={series.id} data-drag-id="habit-row"
      data-drop-target={onDrag ? `habit:${group}:${series.id}` : undefined} onPointerDown={onDrag ? (e) => onDrag(e, series) : undefined}
      className="group relative surface-card rounded-card px-3 py-2 transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus">
      {drop?.id === series.id && <span aria-hidden="true" data-habit-drop={drop.zone} className={`pointer-events-none absolute inset-x-1 h-0.5 rounded-control bg-accent ${drop.zone === 'before' ? '-top-px' : '-bottom-px'}`} />}
      <div className={COLS}>
        <HabitTile series={series} />
        <Tooltip label={title}>
        <button type="button" onClick={() => openHabit(series.id)} tabIndex={-1} className="min-w-0 text-start" data-habit-open>
          <span className="block truncate text-body font-medium text-strong" data-habit-title>{tileTitle(series, t('Untitled'))}</span>
          <span className="flex min-w-0 items-center gap-2 text-meta">
            {/* The streak leads, in the habit's colour while it runs (fork: habits-cards). */}
            <span className={`flex shrink-0 items-center gap-0.5 tabular-nums ${streak > 0 ? 'font-semibold text-hue-solid' : 'text-faint'}`} data-board-streak={streak}>
              <Icon name="flame" size="xs" />{streak}
            </span>
            {facts && <span className={`truncate ${stats?.backOnTrack ? 'text-hue' : 'text-muted'}`} data-habit-measure>{facts}</span>}
            <TrendChange trend={trend} span="week" />
          </span>
        </button>
        </Tooltip>
        <ActionMenu label={t('More ways to check in {title}', { title })} align="end" width="sm:w-56" groups={[{ items }, { items: moves }].filter((g) => g.items.length > 0)}
          trigger={<Icon name="ellipsis" size="sm" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target px-1 text-faint opacity-0 pointer-coarse:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100" />
        {days.map((c) => <Day key={c.date} series={series} cell={c} today={today} check={check} goal={goal} unit={series.habit_unit} note={notes.has(dayKey(c) ?? '')} instances={multi} />)}
      </div>
      <CheckInNote seriesId={series.id} title={title} measure={measureUnit(series)} className="ms-13 max-w-md pt-1" />
    </li>
  )
}

export function HabitBoard({ groups, rowsOf, hue, today, opts, move, instances, done = [], settled = [] }: {
  groups: readonly { g: HabitGroup; items: readonly Task[] }[]
  rowsOf: (t: Task) => readonly Task[]
  hue: (t: Task) => HueName
  today: string
  opts?: HabitOptions
  /** The times and instance records of habits made of instances (habit-times D6). */
  instances?: InstancesView
  /** Habits done or skipped today, folded at the end (fork: habits-done-today). */
  done?: readonly Task[]
  /** Habits skipped or failed today, folded after them (today-habit-deck D7). */
  settled?: readonly Task[]
  move?: HabitMove
}) {
  const [drop, setDrop] = useState<RowDrop>(null)
  // A mouse or pen drag within the row's own part (D3); touch keeps its hold for the menu.
  const drag = (g: HabitGroup, part: readonly string[]) => (e: ReactPointerEvent, series: Task) => {
    if (!move || e.pointerType === 'touch' || (e.target as Element).closest('[data-board-cell], [aria-haspopup], input')) return
    let current: RowDrop = null
    const prefix = `habit:${g}:`
    beginDrag(e, {
      label: series.title || t('Untitled'),
      onMove: (target, _x, y) => {
        const id = target?.startsWith(prefix) ? target.slice(prefix.length) : null
        const row = id && id !== series.id ? document.querySelector(`[data-board-row="${CSS.escape(id)}"]`) : null
        const box = row?.getBoundingClientRect()
        const next: RowDrop = id && box ? { id, zone: y - box.top < box.height / 2 ? 'before' : 'after' } : null
        if (next?.id !== current?.id || next?.zone !== current?.zone) { current = next; setDrop(next) }
      },
      onDrop: () => {
        if (!current) return
        const to = dropIndex(part, series.id, current)
        if (to !== part.indexOf(series.id)) void move(part, series.id, to)
      },
      onEnd: () => { current = null; setDrop(null) },
    })
  }
  const days = useMemo(() => {
    const d = new Date(`${today}T00:00:00Z`)
    return Array.from({ length: 7 }, (_, i) => new Date(d.getTime() - (6 - i) * 86_400_000).toISOString().slice(0, 10))
  }, [today])
  return (
    <div className="@container max-w-[60rem]" data-habit-board>
      <Header days={days} today={today} />
      {groups.map(({ g, items }) => (
        <section key={g} aria-label={GROUP_TITLE[g]()} data-habit-group={g} className="mt-3">
          {/* A plain heading over the cards: a band would compete with them (fork: habits-cards). */}
          <h3 className="px-1 pb-1.5 pt-2 text-meta font-medium text-muted">{GROUP_TITLE[g]()}</h3>
          <ul className="space-y-2">
            {items.map((x, _i, all) => {
              const part = all.map((y) => y.id)
              return <BoardRow key={x.id} series={x} rows={rowsOf(x)} today={today} opts={opts} hue={hue(x)} instances={instances} group={g}
                place={move ? { part, move } : undefined} drop={drop} onDrag={move ? drag(g, part) : undefined} />
            })}
          </ul>
        </section>
      ))}
      {(['done', 'settled'] as const).map((kind) => (
        <DoneToday key={kind} kind={kind} habits={kind === 'done' ? done : settled} className="mt-2" listClassName="space-y-2">
          {(x) => <BoardRow key={x.id} series={x} rows={rowsOf(x)} today={today} opts={opts} hue={hue(x)} instances={instances} />}
        </DoneToday>
      ))}
    </div>
  )
}
