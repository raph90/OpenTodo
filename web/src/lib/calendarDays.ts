// The Day and Week grids as data (OpenSpec `time-blocking`, split out of CalendarView
// by web-component-structure): each day's unscheduled lane, its task blocks and the
// subscribed calendars' events, laid out in lanes; and the keyboard order over them.
// Calendar slots (calendar-slots D4) are one more kind of block in the same layout;
// the tasks they show are not drawn again. Projected occurrences of repeating tasks
// (series-occurrences D3) are read-only blocks in the same layout, never in the order.
import { allDayEvents, blockFor, eventBlocks, MIN_BLOCK_MINUTES, type Block, type EventBlock } from './calendar'
import { layoutDay, MAX_LANES, type DayLayout } from './layout'
import { compareByPosition } from './ordering'
import { isProjectionId, type Projection } from './occurrences'
import { heldTaskIds, type SlotView } from './slots'
import { instanceId } from './habitInstances'
import type { CalendarEvent, Task } from './types'
import { daysBetweenISO } from './dates'
import { allBlocks, hasTimeBlocks } from './timeBlocks'
import { blockSpan, timeBlockId } from './timeBlockEdits'
import { spanCovers, spanOf, type Span } from './span'

/** Selection belongs to the displayed placement, not the series row earlier in the week. */
/** `key`, one of several placements of the day (calendar-habit-placements D2): its block is keyed by the record's id, not the task's. */
export interface HabitPlacement { id: string; seriesId: string; date: string; time: string; key?: string }
export type CalendarTask = Task & { placement?: HabitPlacement }
type TaskBlock = Block & { placement?: HabitPlacement; task?: Task }

export interface DayData {
  date: string
  lane: Task[]
  blocks: Map<string, TaskBlock>
  /** Timed events of subscribed calendars, keyed `event:<id>` like their layout entries. */
  events: Map<string, EventBlock>
  /** The day's slots, keyed `slot:<id>` like their layout entries (calendar-slots). */
  slots: Map<string, SlotView>
  /** What every slot of the day changes in its load, drawn or hidden by the Show menu (fork: calendar-show-filter); absent: `slots` decides. */
  slotLoad?: { extra: number; covered: number }
  /** Habit projections a stored slot holds while slots are hidden: the slot's reservation already counts them. */
  slotHeld?: ReadonlySet<string>
  allDay: CalendarEvent[]
  /** Timed projections, keyed by projection id like their layout entries (series-occurrences D3). */
  projected: Map<string, { block: Block; projection: Projection }>
  /** A task's other time blocks on this day, keyed `tb:<task id>:<index>` (task-time-blocks D4); `nth` of `of` in time order. */
  timeBlocks: Map<string, { task: Task; block: Block; index: number; nth: number; of: number }>
  /** The place of the due block of a task with several blocks, by task id. */
  blockPlace: Map<string, { nth: number; of: number }>
  /** Date-only projections, drawn in the lane after its tasks. */
  laneProjected: Projection[]
  /**
   * Spans covering the day (multi-day-tasks D3): drawn as bars in the all-day strip,
   * never in the lane or on the grid; their capacity stays on the due day.
   */
  spans: DaySpan[]
  /**
   * The habits a slot of the day shows (fork: habits-in-slots): a timed habit block whose start
   * falls inside a slot is a row of that slot instead of a block of its own. Keyed `slot:<id>`.
   */
  slotHabits: Map<string, SlotHabit[]>
  layout: DayLayout
}

/** A habit shown in a slot: today's habit task, or a projection (an instance, a later day's occurrence). */
/** `instance`: the habit instance's id, when it has one: a slot lists instances by it (habit-times D4). */
export type SlotHabit = ({ kind: 'task'; id: string; task: CalendarTask; start: number } | { kind: 'projection'; id: string; projection: Projection; start: number }) & { instance?: string }

/** A span task, or a projected occurrence of a span series, on one of its days. */
export type DaySpan = { kind: 'task'; id: string; task: Task; span: Span } | { kind: 'projected'; id: string; projection: Projection; span: Span }

export const isEventId = (id: string): boolean => id.startsWith('event:')

/** The spans of `shown` and of the span projections (multi-day-tasks D3, D6), in no order. */
export function spanEntries(shown: readonly Task[], projections: readonly Projection[]): DaySpan[] {
  const out: DaySpan[] = []
  for (const task of shown) {
    const span = spanOf(task)
    if (span) out.push({ kind: 'task', id: task.id, task, span })
  }
  for (const p of projections) {
    if (p.spanFirst) out.push({ kind: 'projected', id: p.id, projection: p, span: { first: p.spanFirst, last: p.date, length: daysBetweenISO(p.spanFirst, p.date) + 1 } })
  }
  return out
}

const NO_SLOT_VIEWS = new Map<string, SlotView[]>()
const NO_PROJECTIONS: readonly Projection[] = []

/**
 * The days on screen: a task with a due time is a block as long as its estimate,
 * date-only tasks sit in the lane (by priority, then position). Events and slots share the
 * lanes and the overlap marker with task blocks; capacity counts events only when the device counts meetings (meeting-aware-capacity).
 */
export function calendarDays(dates: readonly string[], shown: readonly CalendarTask[], events: readonly CalendarEvent[], zone?: string, slots: ReadonlyMap<string, SlotView[]> = NO_SLOT_VIEWS, projections: readonly Projection[] = NO_PROJECTIONS,
  habitOf: (task: Task) => boolean = (task) => !!task.habit): DayData[] {
  const spans = spanEntries(shown, projections)
  const spanIds = new Set(spans.map((x) => x.id))
  return dates.map((d) => {
    const lane: Task[] = []
    const blocks = new Map<string, TaskBlock>()
    const views = slots.get(d) ?? []
    const held = heldTaskIds(views)
    // The slot whose time holds a habit's start (fork: habits-in-slots), the earliest-starting on an overlap.
    const holder = (start: number) => views.filter((v) => start >= v.start && start < v.end).sort((a, b) => a.start - b.start)[0]
    const slotHabits = new Map<string, SlotHabit[]>()
    // An instance put in a slot (Put in) belongs to that slot whatever its time; the others to the slot their time falls in.
    const joinSlot = (start: number, entry: (start: number) => SlotHabit, instance?: string): boolean => {
      const v = (instance ? views.find((x) => x.instanceIds.includes(instance)) : undefined) ?? holder(start)
      if (!v) return false
      const list = slotHabits.get(v.key)
      if (list) list.push(entry(start))
      else slotHabits.set(v.key, [entry(start)])
      return true
    }
    for (const task of shown) {
      if (task.due?.date !== d || held.has(task.id) || spanIds.has(task.id)) continue
      const b = blockFor(task)
      const placed = task.placement?.id
      // One of several placements joins under its record's id, so two in one slot stay apart (calendar-habit-placements D3).
      const rowId = task.placement?.key !== undefined ? task.placement.id : task.id
      if (b && habitOf(task) && joinSlot(b.start, (start) => ({ kind: 'task', id: rowId, task, start, ...(placed ? { instance: placed } : {}) }), placed)) continue
      // One of several placements of a habit: its own block, under its record's id (calendar-habit-placements D3).
      if (b && task.placement?.key !== undefined) blocks.set(task.placement.id, { ...b, id: task.placement.id, placement: task.placement, task })
      else if (b) blocks.set(task.id, task.placement ? { ...b, placement: task.placement } : b)
      else lane.push(task)
    }
    lane.sort((a, b) => a.priority - b.priority || compareByPosition(a, b))
    // A task's other blocks on this day (task-time-blocks D4): drawn like its block, counted on their day.
    const timeBlocks = new Map<string, { task: Task; block: Block; index: number; nth: number; of: number }>()
    const blockPlace = new Map<string, { nth: number; of: number }>()
    for (const task of shown) {
      if (!hasTimeBlocks(task) || held.has(task.id) || spanIds.has(task.id)) continue
      const all = allBlocks(task)
      all.forEach((b, i) => {
        if (b.date !== d) return
        if (b.index < 0) { blockPlace.set(task.id, { nth: i + 1, of: all.length }); return }
        const id = timeBlockId(task.id, b.index)
        timeBlocks.set(id, { task, block: { id, ...blockSpan(b), estimated: true }, index: b.index, nth: i + 1, of: all.length })
      })
    }
    const evs = new Map(eventBlocks(events, d, zone).map((e) => [e.id, e]))
    const slotMap = new Map(views.map((v) => [v.key, v]))
    const projected = new Map<string, { block: Block; projection: Projection }>()
    const laneProjected: Projection[] = []
    for (const p of projections) {
      if (p.date !== d || spanIds.has(p.id)) continue
      const block = blockFor({ id: p.id, due: { date: p.date, ...(p.time ? { time: p.time } : {}) }, estimate_minutes: p.estimate_minutes })
      const inst = p.instance ? instanceId(p.instance.seriesId, p.instance.date, p.instance.time) : undefined
      if (block && p.habit && joinSlot(block.start, (start) => ({ kind: 'projection', id: p.id, projection: p, start, ...(inst ? { instance: inst } : {}) }), inst)) continue
      if (block) projected.set(p.id, { block, projection: p })
      else laneProjected.push(p)
    }
    laneProjected.sort((a, b) => a.priority - b.priority || a.position - b.position)
    const items = [...blocks.values(), ...[...timeBlocks.values()].map((x) => x.block), ...evs.values(), ...views.map((v) => ({ id: v.key, start: v.start, end: v.end })), ...[...projected.values()].map((x) => x.block)]
    const daySpans = spans.filter((x) => spanCovers(x.span, d))
    for (const list of slotHabits.values()) list.sort((a, b) => a.start - b.start)
    return { slotHabits, date: d, lane, blocks, timeBlocks, blockPlace, events: evs, slots: slotMap, allDay: allDayEvents(events, d), projected, laneProjected, spans: daySpans, layout: layoutDay(items, MAX_LANES, MIN_BLOCK_MINUTES) }
  })
}

/** Keyboard order: each day's spans, lane, then its blocks in time order (tasks only: events and projections are read-only, slots have their own rows). */
export function calendarOrder(days: readonly DayData[]): string[] {
  // A span task takes its place once, on its first shown day, before the day's lane (multi-day-tasks D4).
  const seen = new Set<string>()
  const spansOf = (d: DayData) => d.spans.flatMap((x) => (x.kind === 'task' && !seen.has(x.id) ? (seen.add(x.id), [x.id]) : []))
  return days.flatMap((d) => [...spansOf(d), ...d.lane.map((task) => task.id), ...d.layout.blocks.filter((b) => !isEventId(b.id) && !isProjectionId(b.id) && !d.slots.has(b.id) && !d.timeBlocks.has(b.id)).map((b) => d.blocks.get(b.id)?.placement?.id ?? b.id)])
}
