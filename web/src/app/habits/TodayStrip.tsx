// Today's habits (OpenSpec changes habits-home D3, habits-polish D1, today-habits-cards):
// while Habits is on, a quiet "Habits" link above Today's first group, then one row of
// small flat cards, one per habit due today or earlier, in part-of-the-day order; a
// habit kept today stays, filled and tinted, until the day ends. A card's mark is the
// Habits screen's day mark in the habit's hue and checks in (or takes it back); the
// rest of the card opens the habit. A wide list shows the mark beside the title and
// its measure; a narrow one stacks the mark over the title. The cards share one row,
// wide ones as wide as their content up to a maximum (fork: habit-cards-fit), stacked
// ones on an even grid; what does not fit folds into a "+N" card that opens Habits. No
// heading, count or fold. On the first load: no thread, no menu, no form.
import { useTaskFeature } from '../../lib/allWorkspaces'
import { lazy } from '../../lib/lazy'
import { Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { continuedIds, habitGoal, habitRowsOf, habitStats, habitStep, habitTarget, habitViewDate, isAvoidHabit, isGraduated, isOpenHabit, measureUnit, openRecordOn, threadDays, type DayState, type HabitOptions, type HabitStats } from '../../lib/habits'
import { t } from '../../lib/i18n'
import type { HabitInstance, Project, Reminder, Task } from '../../lib/types'
import { act } from '../actionError'
import { navigate } from '../router'
import { addStepName, habitHue, measureText } from './habitText'
import { checkInInstanceWithUndo, checkInWithUndo, pickDay, uncheckWithUndo } from './habitUndo'
import { dayInstances, dayShare, placeCount } from '../../lib/habitInstances'
import { habitTimesOf, hasInstances } from '../../lib/habitTimes'
import { useHabitInstances, useMembershipMap, useRemindersOf, useUserPrefsRow } from '../../lib/localData'
import { roleOf } from '../../lib/sharing'
import { askWhen, liftCard, WhenHost } from './HabitPlace'
import { CheckInNoteSlot } from './CheckInNoteSlot'
import { DayMark } from './DayMark'
import { HabitTile, tileTitle } from './HabitTile'
import { useHabitOptions } from './useHabitOptions'
import { habitTrends, type Trend } from '../../lib/trends'
import { TrendChange } from '../TrendChange'
import { useSeenOpen } from './DoneToday'
import { deckCount, HabitDeck } from './HabitDeck'
import { amountTarget } from './amountStore'
import { useRowMenuShortcut } from '../menus/useRowMenuShortcut'
import { compareHabits, habitRank } from '../../lib/habitOrder'

// The phone's one Habits row (calm-mobile) draws the same marks; it may import from this file only (phone-ui-trial D1).
export { DayMark, habitHue, useHabitOptions }

const HabitCardMenu = lazy(() => import('./HabitCardMenu'))
const AmountHost = lazy(() => import('./AmountDialog').then((m) => ({ default: m.AmountHost })))

/** A title that starts with an emoji (a pictograph), whose glyph sits a little in from the line's start. */
const EMOJI_START = /^\p{Extended_Pictographic}/u

/** `skipped`: skipped today, a card that shows the skip until the day ends (fork: habit-skip-card). */
export interface StripHabit { task: Task; state: DayState; kept: boolean; skipped: boolean }

/**
 * The strip's habits (D3): due today or earlier and open, or kept today, a met target habit
 * left out; in part-of-the-day order, then the person's own order within it (`rank`,
 * habit-own-order D2), then time and title. `opts` carries the person's first day of the
 * week, which decides a target habit's period (habit-rest-everywhere D2).
 */
export function stripHabits(tasks: readonly Task[], today: string, opts?: HabitOptions, rank: ReadonlyMap<string, number> = new Map()): StripHabit[] {
  const rowsOf = habitRowsOf(tasks)
  const continued = continuedIds(tasks)
  const out: StripHabit[] = []
  for (const x of tasks) {
    if (!isOpenHabit(x) || isGraduated(x) || continued.has(x.id) || !x.due) continue
    const last = threadDays(x, rowsOf(x), today, opts).at(-1)
    const state = last?.state ?? 'pending'
    const kept = state === 'done' || state === 'tiny'
    // Skipped today, it stays a card showing the skip, as a kept one stays filled, whichever day its series stands on (fork: habit-skip-card).
    // Failed today stays a card too, showing its cross (habit-failed D5).
    if (last?.date === today && (state === 'skipped' || state === 'failed')) { out.push({ task: x, state, kept: false, skipped: true }); continue }
    // A target habit whose period is met rests until the next one (habit-targets D1).
    if (!kept && habitTarget(x) && state === 'rest') continue
    // A target habit is offered every day until its period is met, wherever its series stands (fork: target-habit-log).
    if (kept || habitViewDate(x, x.due.date, opts) <= today || habitTarget(x) || openRecordOn(x, rowsOf(x), today)) out.push({ task: x, state, kept, skipped: false })
  }
  const order = compareHabits(rank)
  return out.sort((a, b) => order(a.task, b.task))
}

/** Where Today shows its habits (habits-kept-below): at the top while one is still to do, at the end of the list once all are kept. */
export type HabitsPlace = 'top' | 'end'

/** The place the habits belong in: the end once there are habits and every one is kept. */
export function habitsPlace(habits: readonly StripHabit[]): HabitsPlace {
  return habits.length > 0 && habits.every((h) => h.kept) ? 'end' : 'top'
}

/** The grid (today-habits-cards D2): a card's least width in rem, wide and stacked, the gap, the "+N" cell's width, and the list width below which cards stack. */
const WIDE_REM = 13.5
const STACKED_REM = 4.5
const GAP_REM = 0.5
const MORE_REM = 2.75
const STACK_BELOW_REM = 30
/** A wide card's greatest width in rem: past it a long title truncates (fork: habit-cards-fit). */
const WIDE_MAX_CLASS = 'max-w-76'

/**
 * The row at a list width in px (D2, D3): whether the cards stack, how many columns
 * they share, and how many habits show. When they don't all fit, the shown ones leave
 * room for a narrow "+N" cell at the end, and at least one habit always shows.
 */
export function stripGrid(width: number, rem: number, count: number): { cols: number; shown: number; stacked: boolean } {
  const stacked = width < STACK_BELOW_REM * rem
  const step = ((stacked ? STACKED_REM : WIDE_REM) + GAP_REM) * rem
  const cols = Math.max(1, Math.floor((width + GAP_REM * rem) / step))
  if (count <= cols) return { cols, shown: count, stacked }
  const shown = Math.max(1, Math.floor((width - MORE_REM * rem) / step))
  return { cols: shown, shown, stacked }
}

/**
 * The row's columns (fork: habit-cards-fit, upstream #2682). Wide cards get one column each
 * that grows from the least width to the card's content, so a row with room to spare shows
 * whole titles and counts and leaves the room after them, not in empty columns. Stacked cards
 * share the row evenly, as in D2. The "+N" cell takes what it needs.
 */
export function stripColumns(grid: { cols: number; shown: number; stacked: boolean }, more: number): string {
  const cols = grid.stacked ? `repeat(${grid.cols}, minmax(0, 1fr))` : `repeat(${grid.shown}, minmax(${WIDE_REM}rem, max-content))`
  return more > 0 ? `${cols} auto` : cols
}

/** The root font size in px, which sets the rem of the grid (larger text, fewer cards). */
function remPx(): number {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
}

export function useStripHabits(tasks: readonly Task[], today: string, opts: HabitOptions) {
  // In All workspaces a habit of a workspace with Habits off stays out (all-workspaces D5).
  const taskOn = useTaskFeature()
  const stored = useUserPrefsRow()?.habits_manual_order
  return useMemo(() => stripHabits(tasks, today, opts, habitRank(stored)).filter((h) => taskOn(h.task, 'habits')), [tasks, today, opts, taskOn, stored])
}

export function TodayStrip({ tasks, projects, today, place = 'top' }: { tasks: readonly Task[]; projects: readonly Project[]; today: string; place?: HabitsPlace }) {
  // Every habit of the day keeps its card, also one drawn as rows in Today's list (fork: today-habit-cards).
  // A habit kept or skipped today leaves the strip, unless that happened while the strip was in view:
  // that card stays, to take back or add a note to, until Today opens again (fork: habits-done-today).
  const opts = useHabitOptions()
  const strip = useStripHabits(tasks, today, opts)
  const seen = useSeenOpen(useMemo(() => strip.filter((h) => !h.kept && !h.skipped).map((h) => h.task.id), [strip]), today)
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number; rem: number }>({ width: 0, rem: 16 })
  // A narrow list is one deck (today-habit-deck D1): a habit kept, skipped or failed today stays in it, behind the ones due, until the day ends.
  const deck = size.width > 0 && size.width < STACK_BELOW_REM * size.rem
  const habits = useMemo(() => strip.filter((h) => deck || (!h.kept && !h.skipped) || seen.has(h.task.id)), [strip, seen, deck])
  const rowsOf = useMemo(() => habitRowsOf(tasks), [tasks])
  const colours = useMemo(() => new Map(projects.map((p) => [p.id, p.color])), [projects])
  const any = habits.length > 0 && habitsPlace(strip) === place
  const amountDialog = amountTarget.use()
  const anyToday = strip.length > 0 && habitsPlace(strip) === place
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setSize((was) => {
      const next = { width: el.clientWidth, rem: remPx() }
      return next.width === was.width && next.rem === was.rem ? was : next
    })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    // Each measure also reads the root font size, so a change of text size applies with the next resize.
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [any, anyToday])
  // A habit made of instances shows the day's share until it is kept (habit-times D6).
  const reminders = useRemindersOf(useMemo(() => habits.map((h) => h.task.id), [habits]))
  const records = useHabitInstances()
  const memberships = useMembershipMap()
  const cards = useMemo(() => habits.map(({ task, state, kept, skipped }) => ({
    task, state, kept, skipped,
    // Today's placements left (today-habit-deck D4); a viewer places nothing.
    toPlace: roleOf(task.project_id, memberships) === 'viewer' ? 0 : placeCount(task, habitTimesOf(task, reminders), records, today),
    day: kept || skipped ? null : instanceShare(task, today, reminders, records),
    stats: habitStats(task, rowsOf(task), today, opts),
    trend: habitTrends(task, rowsOf(task), today, opts).week,
    hue: habitHue(task, task.project_id ? colours.get(task.project_id) : null),
  })), [habits, rowsOf, today, opts, colours, reminders, records, memberships])
  // Every habit settled before Today opened: an empty box still measures the list, so a narrow one
  // turns into the deck that keeps them (today-habit-deck D1).
  if (!any) return anyToday ? <div ref={box} aria-hidden data-today-habits-measure /> : null
  // Before the first measure (and in tests without layout) every card is drawn, wide.
  const grid = size.width > 0 && !deck ? stripGrid(size.width, size.rem, cards.length) : null
  const shown = grid ? cards.slice(0, grid.shown) : cards
  const more = cards.slice(shown.length).filter((c) => !c.kept && !c.skipped).length
  const stacked = grid?.stacked ?? false
  // Titles line up: while any shown card has a measure, every wide card keeps its line.
  const measured = !stacked && shown.some((c) => cardMeasure(c.stats, c.task.habit_unit))
  const columns = grid ? stripColumns(grid, more) : undefined
  const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
  const deckCards = cards.map((c) => ({ id: c.task.id, settled: c.kept || c.skipped, title: c.task.title || t('Untitled') }))
  return (
    <>
    <section aria-label={t('Habits')} className="mb-4 px-2 max-md:px-0" data-today-habits data-stacked={stacked || undefined}>
      <div className="mb-1.5 flex items-baseline gap-2 max-md:mx-2">
        <button type="button" onClick={() => navigate({ view: 'habits' })} data-strip-habits
          className={`rounded-control text-meta font-medium text-muted hover:text-default ${focus}`}>{t('Habits')}</button>
        {deck && <span aria-hidden className="text-meta text-muted tabular-nums" data-deck-count>{deckCount(deckCards)}</span>}
      </div>
      <div ref={box}>
      {deck ? (
        <HabitDeck key={today} cards={deckCards} today={today}
          lift={(id, e, onLift) => { const c = cards.find((x) => x.task.id === id); // Only a touch hold lifts from the deck: a mouse or pen drag there is the swipe (right-click places).
            if (c && c.toPlace > 0 && e.pointerType === 'touch') liftCard(id, c.task.title || t('Untitled'), e, onLift) }}
          render={(id) => { const c = cards.find((x) => x.task.id === id); return c ? <HabitCard today={today} {...c} stacked={false} measured big /> : null }} />
      ) : (
      <ul className="grid gap-2" style={columns ? { gridTemplateColumns: columns } : { gridAutoFlow: 'column', gridAutoColumns: 'minmax(0, 1fr)' }} data-strip>
        {shown.map((c) => <HabitCard today={today} key={c.task.id} {...c} stacked={stacked} measured={measured} lift />)}
        {more > 0 && (
          <li data-strip-chip="more" className="flex">
            {/* A narrow cell, not a card: it reads as "and more", never as an empty habit. */}
            <button type="button" onClick={() => navigate({ view: 'habits' })} aria-label={t('{n, plural, one {# more habit} other {# more habits}}', { n: more })} data-strip-more
              className={`touch-target flex min-w-9 items-center justify-center rounded-control px-1.5 text-meta text-muted tabular-nums hover:bg-hover hover:text-default ${focus}`}>+{more}</button>
          </li>
        )}
      </ul>
      )}
      </div>
    </section>
    <WhenHost />
    {amountDialog && <Suspense fallback={null}><AmountHost /></Suspense>}
    {/* "How did it go?" under the strip for the habit just checked in (habit-notes D2). */}
    {habits.map(({ task }) => <CheckInNoteSlot key={task.id} seriesId={task.id} title={task.title || t('Untitled')} measure={measureUnit(task)} className="-mt-2 mb-4 max-w-md px-2" />)}
    </>
  )
}

/** Instances done of a habit's set times today. */
interface DayShare { done: number; total: number }

/** The day's share of a habit made of instances (habit-times D6): instances done of its times; null for any other habit. */
function instanceShare(task: Task, today: string, reminders: readonly Reminder[], records: readonly HabitInstance[]): DayShare | null {
  const times = habitTimesOf(task, reminders)
  if (!hasInstances(task, times)) return null
  const { done, total } = dayShare(dayInstances(task.id, today, times, records))
  return { done, total }
}

/** The card's measure (D1): the Habits screen's, a plain habit's kept count with its span ("4 of last 7"). */
function cardMeasure(stats: HabitStats | null, unit?: string): string | null {
  if (stats && !stats.backOnTrack && !stats.period && !stats.goal && stats.keptOf > 0) return t('{kept} of last {of}', { kept: stats.kept, of: stats.keptOf })
  return measureText(stats, unit)
}

/**
 * One habit's card (D1): the day mark checks in, a toggle pressed while kept that takes
 * the check-in back (habits-complete D4); an amount habit's mark keeps adding and fills
 * by its share. The title's button covers the rest of the card and opens the habit.
 */
function HabitCard({ today, task, kept, skipped, day, stacked, measured, stats, trend, state, hue, big = false, toPlace = 0, lift = false }: { today: string; task: Task; kept: boolean; skipped: boolean; day: DayShare | null; stacked: boolean; measured: boolean; stats: HabitStats | null; trend: Trend; state: DayState; hue: string; big?: boolean; toPlace?: number; lift?: boolean }) {
  // `big`: the deck's card (today-habit-deck D1): the habit's tile, the title without its leading emoji, and a large ring at the end.
  const title = big ? tileTitle(task, t('Untitled')) : task.title || t('Untitled')
  const amount = habitGoal(task) > 0
  // A habit made of instances fills by the share done and reads "1/3"; its mark checks in the next pending one (habit-times D6).
  const share = amount && stats?.goal ? Math.min(1, (stats.amount ?? 0) / stats.goal) : day?.done ? day.done / day.total : undefined
  const measure = day ? `${day.done}/${day.total}` : cardMeasure(stats, task.habit_unit)
  // An avoidance habit's mark toggles today between clean and slipped (habit-avoidance D4).
  const avoid = isAvoidHabit(task)
  const check = () => act(avoid ? pickDay(task.id, today, kept ? 'slipped' : 'clear') : day ? checkInInstanceWithUndo(task.id, null) : kept && !amount ? uncheckWithUndo(task.id) : checkInWithUndo(task.id, false))
  const emojiTitle = EMOJI_START.test(title)
  const mark: DayState = avoid || kept || skipped ? state : 'pending'
  // A skip has no check-in to take back here: the mark only shows it; Undo or the habit's page changes it (fork: habit-skip-card).
  const [menu, setMenu] = useState<{ x: number; y: number; control: HTMLElement } | null>(null)
  const openMenu = useRowMenuShortcut({ openMenu: () => {
    const control = document.activeElement
    if (!(control instanceof HTMLElement)) return
    const rect = control.getBoundingClientRect()
    setMenu({ x: rect.left, y: rect.bottom, control })
  } })
  const ringEl = skipped ? <span className="pointer-events-none relative z-1 flex shrink-0 items-center justify-center" data-strip-skipped><DayMark state={mark} later={false} size={big ? 'xl' : 'lg'} /><span className="sr-only">{mark === 'failed' ? t('Failed') : t('Skipped')}</span></span> : (
      <button type="button" aria-label={avoid ? (kept ? t('Log slip for {title}', { title }) : t('Clear slip for {title}', { title })) : amount ? addStepName(habitStep(task), task.habit_unit, title, task.habit_ask) : t('Check in {title}', { title })}
        aria-pressed={amount ? undefined : kept} data-kept={kept || undefined} data-strip-check
        onKeyDown={(e) => {
          if (e.key !== ' ' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || kept || amount || day || avoid) return
          e.preventDefault()
          e.stopPropagation()
          if (!e.repeat) act(checkInWithUndo(task.id, true))
        }}
        onClick={check}
        className={`touch-target relative z-1 flex shrink-0 items-center justify-center rounded-full ${kept ? '[&>span]:ring-2 [&>span]:ring-surface' : ''} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [&>[data-ring=due]]:hover:bg-hue-soft`}>
        <DayMark state={mark} later={false} share={share} size={big ? 'xl' : 'lg'} />
      </button>
      )
  return (
    <li data-strip-chip={task.id} data-hue={hue} data-to-place={toPlace || undefined} data-drag-id="habit-card"
      // A row card lifts to be placed into the day (today-habit-deck D5); the deck lifts its top card itself.
      onPointerDown={lift && toPlace > 0 ? (e) => liftCard(task.id, task.title || t('Untitled'), e) : undefined}
      onKeyDown={openMenu}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
        // The card places the habit. Its check-in control opens the check-in menu.
        if (toPlace > 0 && !(e.target as Element).closest('[data-strip-check]')) { askWhen(task.id, task.title || t('Untitled')); return }
        const control = (e.target as Element).closest<HTMLElement>('button') ?? e.currentTarget.querySelector<HTMLElement>('[data-strip-open]')
        if (!control) return
        setMenu({ x: e.clientX, y: e.clientY, control })
      }} data-kept-card={kept || undefined} data-skipped-card={skipped || undefined}
      className={`relative flex min-w-0 rounded-card border max-md:rounded-phone-card transition-colors duration-(--duration-moment)
        ${stacked ? 'flex-col items-center gap-1.5 px-1.5 pt-2.5 pb-2' : big ? 'items-center gap-3 px-3 py-3' : `items-center gap-3 px-3 py-2.5 ${WIDE_MAX_CLASS}`}
        ${kept ? 'ui-group-tint border-transparent' : 'border-default bg-surface hover:bg-hover dark:bg-raised dark:hover:bg-hover'}`}>
      {big && <span className="relative z-1 shrink-0"><HabitTile series={task} /></span>}
      {!big && ringEl}
      <div className={`flex min-w-0 flex-col ${stacked ? 'w-full items-center text-center' : 'flex-1'}`}>
        {/* The card's own target: the title's button stretches over it (the mark sits above). */}
        <button type="button" onClick={() => navigate({ view: 'habits', id: task.id })} data-strip-open
          className={`min-w-0 max-w-full rounded-card text-default after:absolute after:inset-0 after:rounded-card max-md:after:rounded-phone-card after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus
            ${stacked ? 'text-hint' : 'text-start text-body'}`}>
          {/* A button does not clamp its own lines: a span inside it does, two lines ending in an ellipsis (state-fixes). */}
          <span className="line-clamp-2 break-words">{title}</span>
        </button>
        {/* Under a title that starts with an emoji, the count steps in by the emoji's side bearing to line up with the title text (fork: habit-count-indent). */}
        {measure ? (
          <span className={`flex min-w-0 items-center gap-x-1.5 ${big ? '' : 'flex-wrap'} ${stacked ? 'justify-center' : emojiTitle ? 'ps-1' : ''}`}>
            {/* A stacked card has no room for the count: it is spoken, and the week's change shows (fork: habit-goal-trends). */}
            <span className={stacked ? 'sr-only' : 'whitespace-nowrap text-hint text-muted tabular-nums'} data-strip-measure data-emoji-lead={emojiTitle || undefined}>{measure}</span>
            <TrendChange trend={trend} span="week" />
          </span>
        ) : stacked ? <TrendChange trend={trend} span="week" />
          : measured && <span aria-hidden className="text-hint">{'\u00a0'}</span>}
      </div>
      {big && ringEl}
      {menu && <Suspense fallback={null}><HabitCardMenu task={task} kept={kept || skipped} instances={!!day} today={today} at={menu} onClose={() => {
        setMenu(null)
        menu.control.focus({ preventScroll: true })
      }} /></Suspense>}
    </li>
  )
}
