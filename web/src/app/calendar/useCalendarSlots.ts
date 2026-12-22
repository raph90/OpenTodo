// Slots in the Day and Week views (OpenSpec change calendar-slots): the shown days'
// slots with the tasks they hold, today's slots as fixed obstacles of re-planning
// (D8), drops onto, out of and with a slot (D3, D5), and New slot (the focused day,
// the next free quarter hour). Split out of CalendarView, which stays a composer.
import { useMemo } from 'react'
import { formatTime as toHHMM } from '../../lib/calendar'
import type { DayData } from '../../lib/calendarDays'
import { dueFromView } from '../../lib/dates'
import { useHabitInstances } from '../../lib/localData'
import { addTaskToSlot, isSlotKey, slotCapacity, moveSlot, resizeSlot, slotsByDate, takeOutOfSlot, useSlots, type SlotView } from '../../lib/slots'
import type { CalendarShow } from '../../lib/calendarShow'
import type { Due, Task } from '../../lib/types'
import type { DropTarget } from '../calendarDrag'
import { newSlotOn, runSlot } from './slotActions'
import { instanceId } from '../../lib/habitInstances'
import type { Projection } from '../../lib/occurrences'

/**
 * The shown days' slots by date, and today's slot intervals for re-planning. `show` (the Show
 * menu, fork: calendar-show-filter) hides every slot, or the rows of hidden kinds inside one;
 * re-planning still steps around every slot, shown or not.
 */
export function useSlotViews(dates: readonly string[], taskMap: ReadonlyMap<string, Task>, today: string, loaded = true, show?: Pick<CalendarShow, 'slots' | 'drawn'>) {
  const rows = useSlots()
  // The habit instances put in a slot count in its progress (habit-times D4).
  const records = useHabitInstances()
  // A slot waits for the tasks it shows: before they are read it would say "0 of 0 done" (state-fixes).
  const all = useMemo(() => (loaded ? slotsByDate(rows, dates, taskMap, records) : slotsByDate([], dates, taskMap)), [rows, dates, taskMap, records, loaded])
  // Slots hidden: none drawn, their date-only tasks in the day lane as any. Rows of a hidden kind leave the slot's checklist.
  const slotViews = useMemo(() => {
    if (!show) return all
    if (!show.slots) return slotsByDate([], dates, taskMap)
    return new Map([...all].map(([date, views]) => [date, views.map((v) => ({ ...v, open: [...show.drawn(v.open)], done: [...show.drawn(v.done)] }))]))
  }, [all, show, dates, taskMap])
  const obstacles = useMemo(() => (all.get(today) ?? []).map((v) => ({ start: v.start, end: v.end })), [all, today])
  return { slotViews, obstacles, allSlots: all }
}

/** The days with every slot's load, so hiding slots or their tasks never frees the time they reserve. */
export function withSlotLoad(days: DayData[], all: ReadonlyMap<string, SlotView[]>): DayData[] {
  return days.map((d) => {
    const views = all.get(d.date) ?? []
    // A habit drawn as a block only because slots are hidden is still inside its slot's time.
    // As the drawn slots take them (calendarDays): an instance put in a slot is its slot's whatever its time.
    const listed = new Set(views.flatMap((v) => v.instanceIds))
    const inSlot = (p: Projection, start: number) => (p.instance && listed.has(instanceId(p.instance.seriesId, p.instance.date, p.instance.time))) || views.some((v) => start >= v.start && start < v.end)
    const slotHeld = new Set([...d.projected].filter(([, x]) => x.projection.habit && inSlot(x.projection, x.block.start)).map(([id]) => id))
    return { ...d, slotLoad: slotCapacity(views), slotHeld }
  })
}

/**
 * Every slot by `slot:<id>`, and the slot that holds each task, from the slots as stored, not as
 * the Show menu draws them: a move takes a slot's hidden tasks along, and a hidden slot's task
 * leaves it when dragged to a time.
 */
export function useSlotIndex(all: ReadonlyMap<string, SlotView[]>) {
  return useMemo(() => {
    const slotIndex = new Map([...all.values()].flat().map((v) => [v.key, v] as const))
    const heldBy = new Map<string, SlotView>()
    for (const v of slotIndex.values()) for (const tk of [...v.open, ...v.done]) heldBy.set(tk.id, v)
    return { slotIndex, heldBy }
  }, [all])
}

/**
 * The slot part of a drop: a slot moved or resized, a task dropped on a slot, a row
 * dragged out of its slot. True when it handled the drop (one batch with Undo).
 */
export function commitSlotDrop(id: string, target: DropTarget, c: { slotIndex: Map<string, SlotView>; heldBy: Map<string, SlotView>; task?: Task; stored?: Due | null; zone?: string }): boolean {
  const sv = isSlotKey(id) ? c.slotIndex.get(id) : undefined
  if (sv) {
    if (target.type === 'slot') void runSlot(moveSlot(sv, target.date, target.start))
    else if (target.type === 'resize') void runSlot(resizeSlot(sv.slot, target.estimate))
    return true
  }
  const held = c.heldBy.get(id)
  if (target.type === 'into-slot') {
    if (held?.slot.id !== target.slotId) void runSlot(addTaskToSlot(target.slotId, id, c.zone))
    return true
  }
  if (held && c.task && (target.type === 'slot' || target.type === 'lane')) {
    const due = target.type === 'slot' ? dueFromView(c.stored, { date: target.date, time: toHHMM(target.start) })
      : c.task.due?.date !== target.date ? dueFromView(c.stored, { date: target.date }) : null
    void runSlot(takeOutOfSlot(held.slot, id, due))
    return true
  }
  return false
}

/** New slot from the Day or Week menu: the selected item's day when shown, else today or the first day. */
export function newSlotFor(c: { selectedDate?: string | null; dates: readonly string[]; days: readonly DayData[]; today: string; nowMinutes: number; startHour: number; zone?: string }): Promise<string> {
  const date = c.selectedDate && c.dates.includes(c.selectedDate) ? c.selectedDate : c.dates.includes(c.today) ? c.today : c.dates[0]
  const day = c.days.find((d) => d.date === date)
  const busy = day ? day.layout.blocks.filter((b) => !day.events.get(b.id)?.event.free) : []
  return newSlotOn(date, date === c.today ? c.nowMinutes : c.startHour * 60, busy, c.zone)
}
