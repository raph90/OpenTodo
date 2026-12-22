// Calendar slots (OpenSpec change calendar-slots): one block on the Day and Week
// grid that holds a checklist of small tasks, such as "Admin" on Wednesday from
// 16:00 for 45 minutes. A slot is a personal synced entity (design D1); the tasks
// it shows are derived here (D2) and every action is one undoable batch of
// ordinary field edits (D3, D5). No field is added to tasks: a slotted task is an
// ordinary task due on the slot's day without a time.
import { withSlotLock } from './slotLock'
import { hlcSeed } from './hlc'
import { useMemo } from 'react'
import type { ProposedChange } from './assistantTypes'
import type { SlotHabit } from './calendarDays'
import { DAY_MINUTES, SLOT_MINUTES } from './calendar'
import { db, type AssistantUndo } from './db'
import { formatMinutes } from './duration'
import { localDate, localDueOf } from './dates'
import { clockMinutes, clockOf, fitInFrame } from './frames'
import { dayInstances, planInstance } from './habitInstances'
import { habitTimesOf, hasInstances } from './habitTimes'
import { t } from './i18n'
import { uuid } from './ids'
import { useHabitInstances } from './localData'
import { liveSnapshot } from './liveSnapshot'
import { createStore } from './store'
import { getDeviceId, SLOT_DEFAULTS } from './ops'
import { canEditTask, membershipMap } from './sharing'
import type { Due, HabitInstance, Membership, Slot, Task } from './types'
import { applyBatch } from './undo'
import { withoutKept } from './subtasks'
import { seriesDateRefusal } from './seriesDates'

/** The most tasks one slot lists (design D1). */
export const MAX_SLOT_TASKS = 20
/** Lengths a slot can have: 15 to 480 minutes in 15-minute steps (design D1). */
export const MIN_SLOT_MINUTES = 15
export const MAX_SLOT_MINUTES = 480
export const DEFAULT_SLOT_MINUTES = 30
export const MAX_SLOT_TITLE = 200
/** A slot's grid id, next to task ids and `event:` ids in a day's layout. */
export const SLOT_KEY = 'slot:'
export const isSlotKey = (id: string): boolean => id.startsWith(SLOT_KEY)
export const slotKey = (id: string): string => SLOT_KEY + id

/** A slot's name: its title, or "Slot". */
export function slotName(slot: Pick<Slot, 'title'>): string {
  return slot.title.trim() || t('Slot')
}

/** Live slots with a date and a readable start, created first first (design D2's tie rule). */
export function liveSlots(slots: readonly Slot[]): Slot[] {
  return slots
    .filter((s) => !s.deleted_at && !!s.date && clockMinutes(s.start) !== null)
    .sort((a, b) => a.created_at - b.created_at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** A slot on one day with the tasks it shows. */
export interface SlotView {
  /** `slot:<id>`, its id in the day's layout. */
  key: string
  slot: Slot
  start: number
  end: number
  /** Open shown tasks in list order. */
  open: Task[]
  /** Completed shown tasks in list order, drawn checked after the open ones. */
  done: Task[]
  /** Sum of the open tasks' estimates. */
  estimate: number
  /** What the slot counts toward capacity: the greater of its length and `estimate` (design D6). */
  counted: number
  /** The estimates exceed the length ("50m in 45m"). */
  overfull: boolean
  /**
   * Listed ids that are no task here, in list order: candidate habit instance ids (habit-times D4).
   * Today matches them against its instances; an unknown id is simply never matched.
   */
  instanceIds: string[]
  /** The listed instances with a record of the slot's day, and how many of them are done (D4: counted when checked in). */
  instances: { done: number; total: number }
  /** Those instances one by one: the slot's count adds the ones its drawn habits do not show (fork: slot-dialog). */
  instanceRecords: { id: string; done: boolean }[]
}

/**
 * The slots of `date` and the tasks each shows (design D2): a listed task that is
 * known, not deleted and due on the slot's date in the viewer's zone (or undated).
 * When two slots of the day list the same task, the slot created first shows it.
 * `tasks` holds every local task by id with its due as viewed (open and completed).
 * A listed id that is no task is a candidate habit instance id (habit-times D4, RF5);
 * `records` (the device's habit instances) lets the slot count the ones of its day.
 */
export function slotsOnDate(slots: readonly Slot[], date: string, tasks: ReadonlyMap<string, Task>, records: readonly HabitInstance[] = []): SlotView[] {
  const claimed = new Set<string>()
  const out: SlotView[] = []
  const recordOf = records.length ? new Map(records.filter((r) => r.date === date && !r.deleted_at).map((r) => [r.id, r])) : null
  for (const slot of liveSlots(slots)) {
    if (slot.date !== date) continue
    const open: Task[] = []
    const done: Task[] = []
    const instanceIds: string[] = []
    const instances = { done: 0, total: 0 }
    const instanceRecords: { id: string; done: boolean }[] = []
    for (const id of slot.task_ids ?? []) {
      const task = tasks.get(id)
      if (claimed.has(id)) continue
      if (!task) {
        claimed.add(id)
        instanceIds.push(id)
        const record = recordOf?.get(id)
        if (record) {
          const done = record.outcome === 'done' || record.outcome === 'tiny'
          instances.total++
          if (done) instances.done++
          instanceRecords.push({ id, done })
        }
        continue
      }
      if (task.deleted_at || (task.due && task.due.date !== date)) continue
      claimed.add(id)
      ;(task.completed_at ? done : open).push(task)
    }
    const start = clockMinutes(slot.start)!
    const minutes = Math.max(1, slot.minutes || DEFAULT_SLOT_MINUTES)
    const estimate = open.reduce((sum, task) => sum + (task.estimate_minutes || 0), 0)
    out.push({ key: slotKey(slot.id), slot, start, end: Math.min(DAY_MINUTES, start + minutes), open, done, estimate, counted: Math.max(minutes, estimate), overfull: estimate > minutes, instanceIds, instances, instanceRecords })
  }
  return out
}

/** The slots of each date. */
export function slotsByDate(slots: readonly Slot[], dates: readonly string[], tasks: ReadonlyMap<string, Task>, records?: readonly HabitInstance[]): Map<string, SlotView[]> {
  const out = new Map<string, SlotView[]>()
  if (!slots.length) return out
  for (const d of dates) {
    const views = slotsOnDate(slots, d, tasks, records)
    if (views.length) out.set(d, views)
  }
  return out
}

/** The ids of the tasks a day's slots show; they are not drawn again as blocks or in the lane. */
export function heldTaskIds(views: readonly SlotView[] | undefined): Set<string> {
  const out = new Set<string>()
  for (const v of views ?? []) for (const task of [...v.open, ...v.done]) out.add(task.id)
  return out
}

/**
 * What a day's slots change in its capacity (design D6): each slot counts once with
 * the greater of its length and its open tasks' estimates, and its tasks are not
 * counted again. `extra` is added to the day's task estimates (which already hold
 * the slotted tasks'), `covered` the unestimated tasks a slot accounts for.
 */
export function slotCapacity(views: readonly SlotView[] | undefined): { extra: number; covered: number } {
  let extra = 0, covered = 0
  for (const v of views ?? []) {
    extra += v.counted - v.estimate
    covered += v.open.filter((task) => !task.estimate_minutes).length
  }
  return { extra, covered }
}

/** "2 of 5 done", or "50m in 45m" when the estimates exceed the length (design D6). */
export function slotCount(view: SlotView, habits?: readonly SlotHabit[]): string {
  if (view.overfull) return t('{estimate} in {length}', { estimate: formatMinutes(view.estimate), length: formatMinutes(view.end - view.start) })
  return t('{done} of {total} done', slotProgress(view, habits))
}

/**
 * How much of a slot is done: its tasks, the habits drawn in it (fork: habits-in-slots), and each
 * instance put in it that none of them is, once; without drawn habits, its stored instances.
 */
export function slotProgress(view: SlotView, habits?: readonly SlotHabit[]): { done: number; total: number } {
  const shown = new Set(habits?.flatMap((h) => (h.instance ? [h.instance] : [])))
  const extra = view.instanceRecords?.filter((r) => !shown.has(r.id)) ?? []
  const habit = habits ? { done: habits.filter(slotHabitDone).length + extra.filter((r) => r.done).length, total: habits.length + extra.length } : view.instances
  return { done: view.done.length + habit.done, total: view.open.length + view.done.length + habit.total }
}

/** A habit in a slot is done once checked in (a skip is not done). */
export function slotHabitDone(h: SlotHabit): boolean {
  return h.kind === 'projection' ? !!h.projection.done : !!h.task.completed_at && !h.task.skipped
}

/** The slot of `date` whose time holds `minutes` (a placement's start, design D7), or null. */
export function slotAt(views: readonly SlotView[] | undefined, minutes: number): SlotView | null {
  return views?.find((v) => v.start <= minutes && minutes < v.end) ?? null
}

/** The slot that shows a task on its due date, from slots in any order, or null (list rows, design D8). */
export function slotOf(task: Pick<Task, 'id' | 'due' | 'deleted_at'>, slots: readonly Slot[], zone?: string): Slot | null {
  const date = localDate(task.due, zone)
  if (!date || task.deleted_at) return null
  for (const s of liveSlots(slots)) if (s.date === date && s.task_ids?.includes(task.id)) return s
  return null
}

// ---- reads for screens ----

const slotRows = liveSnapshot('slots', () => db.slots.toArray())
const NO_SLOTS: Slot[] = []

/** Every local slot row (deleted ones too; the helpers above filter). */
export function useSlots(): Slot[] {
  return slotRows.use() ?? NO_SLOTS
}

/** The slot a list row's task is shown in, or null (design D8: the row's time column). */
export function useSlotOf(task: Pick<Task, 'id' | 'due' | 'deleted_at' | 'completed_at'>): Slot | null {
  const slots = useSlots()
  return useMemo(() => (slots.length && !task.due?.time ? slotOf(task, slots) : null), [slots, task])
}

/**
 * For list orders (OpenSpec change slot-list-order D1): the start of the slot that shows a task
 * without a due time, the same slot as its time column, else null; null when there are no slots.
 */
export function useSlotStart(): ((task: Pick<Task, 'id' | 'due' | 'deleted_at'>) => string | null) | undefined {
  const slots = useSlots()
  return useMemo(() => (slots.length ? (task) => (task.due?.time ? null : slotOf(task, slots)?.start ?? null) : undefined), [slots])
}

/** A day's slot views for Today's and Upcoming's slot rows (fork: today-slot-rows D2); undefined without slots. */
export function useSlotViews(tasks: ReadonlyMap<string, Task>): ((date: string) => SlotView[]) | undefined {
  const slots = useSlots()
  // The habit instances put in a slot count in its progress (habit-times D4).
  const records = useHabitInstances()
  return useMemo(() => (slots.length ? (date: string) => slotsOnDate(slots, date, tasks, records) : undefined), [slots, tasks, records])
}

// ---- batches (design D3, D5) ----

export type SlotBatch = { changes: ProposedChange[]; label: string } | { error: string }

/**
 * Adding a task to a slot (design D3): the slot's list with the task at its end,
 * the task's due set to the slot's date without a time when it is not already
 * that, and the task taken out of the day's other slots. `viewedDue` is the
 * task's due in the viewer's zone; `canEdit` whether the user may change it.
 */
export function addChanges(slot: Slot, task: Pick<Task, 'id' | 'due'> & Partial<Pick<Task, 'start' | 'start_time'>>, viewedDue: Due | null, slots: readonly Slot[], canEdit: boolean): SlotBatch {
  const list = slot.task_ids ?? []
  const listed = list.includes(task.id)
  if (!listed && list.length >= MAX_SLOT_TASKS) return { error: t('A slot holds up to {n} tasks.', { n: MAX_SLOT_TASKS }) }
  const dated = viewedDue?.date === slot.date && !viewedDue.time
  if (!dated && !canEdit) return { error: t("You can't change this task's date") }
  const changes: ProposedChange[] = []
  if (!listed) changes.push({ entity: 'slot', entityId: slot.id, patch: { task_ids: [...list, task.id] } })
  // In a slot is planned for its day: a Someday task, or one starting later, starts now (as planning it for today).
  const parked = canEdit && !!task.start && (task.start === 'someday' || task.start > slot.date!)
  const patch: Partial<Task> = { ...(!dated ? { due: { date: slot.date! } } : {}), ...(parked ? { start: null, ...(task.start_time ? { start_time: null } : {}) } : {}) }
  if (Object.keys(patch).length) changes.push({ entity: 'task', entityId: task.id, patch })
  for (const other of slots) {
    if (other.id === slot.id || other.deleted_at || other.date !== slot.date || !other.task_ids?.includes(task.id)) continue
    changes.push({ entity: 'slot', entityId: other.id, patch: { task_ids: other.task_ids.filter((id) => id !== task.id) } })
  }
  return { changes, label: t('Added to {slot}', { slot: slotName(slot) }) }
}

/**
 * Placing a task in a slot's list from Today or Upcoming (fork: today-slot-rows D5): as adding
 * it, but before `before` (at the end when null or not listed); a task already listed moves.
 */
export function placeChanges(slot: Slot, task: Pick<Task, 'id' | 'due'> & Partial<Pick<Task, 'start' | 'start_time'>>, viewedDue: Due | null, slots: readonly Slot[], canEdit: boolean, before: string | null): SlotBatch {
  const added = addChanges(slot, task, viewedDue, slots, canEdit)
  if ('error' in added) return added
  const list = slot.task_ids ?? []
  const rest = list.filter((id) => id !== task.id)
  const at = before ? rest.indexOf(before) : -1
  const next = at < 0 ? [...rest, task.id] : [...rest.slice(0, at), task.id, ...rest.slice(at)]
  const others = added.changes.filter((c) => !(c.entity === 'slot' && c.entityId === slot.id))
  const same = next.length === list.length && next.every((id, i) => id === list[i])
  return { changes: same ? others : [{ entity: 'slot', entityId: slot.id, patch: { task_ids: next } }, ...others], label: t('Moved to {name}', { name: slotName(slot) }) }
}

/**
 * Moving a slot (design D5): its date and start, and when the date changes each
 * shown task the user may edit is dated to the new day; the others stay on their
 * day and stop being shown.
 */
export function moveChanges(view: SlotView, date: string, start: number, memberships: Map<string, Membership>): SlotBatch {
  const patch: Record<string, unknown> = {}
  if (view.slot.date !== date) patch.date = date
  const clock = clockOf(Math.max(0, Math.min(DAY_MINUTES - SLOT_MINUTES, start)))
  if (view.slot.start !== clock) patch.start = clock
  if (!Object.keys(patch).length) return { changes: [], label: '' }
  const changes: ProposedChange[] = [{ entity: 'slot', entityId: view.slot.id, patch }]
  if (patch.date) {
    for (const task of [...view.open, ...view.done]) {
      if (canEditTask(task, memberships)) changes.push({ entity: 'task', entityId: task.id, patch: { due: { date } } })
    }
  }
  return { changes, label: t('{slot} moved', { slot: slotName(view.slot) }) }
}

/** A slot's new length: whole 15-minute steps from 15 to 480 minutes. */
export function clampSlotMinutes(minutes: number): number {
  return Math.max(MIN_SLOT_MINUTES, Math.min(MAX_SLOT_MINUTES, Math.round(minutes / SLOT_MINUTES) * SLOT_MINUTES))
}

/** Taking a task out of a slot (design D5); with `due` (a drop on the grid) the task gets that time too. */
export function takeOutChanges(slot: Slot, taskId: string, due?: Due | null): SlotBatch {
  const changes: ProposedChange[] = [{ entity: 'slot', entityId: slot.id, patch: { task_ids: (slot.task_ids ?? []).filter((id) => id !== taskId) } }]
  if (due) changes.push({ entity: 'task', entityId: taskId, patch: { due } })
  return { changes, label: t('Taken out of {slot}', { slot: slotName(slot) }) }
}

/** The result of a slot action: the undo entry and its toast text, or the refusal. */
export type SlotResult = { entry: AssistantUndo | null; label: string; error?: undefined } | { error: string; entry?: undefined; label?: undefined }

/**
 * A slot-list edit computed from the slot as stored and written, with its Undo, in one
 * transaction: a sync landing between the read and the write never drops or restores an entry.
 */
async function runFresh(slotId: string, compute: (slot: Slot) => SlotBatch | Promise<SlotBatch>): Promise<SlotResult> {
  await getDeviceId()
  // Under the slot lock too: an add reads the list before its write, and would otherwise write back
  // the order it read over this one (fork: slot-dialog).
  return withSlotLock(() => db.transaction('rw', db.tables, async () => {
    const slot = await db.slots.get(slotId)
    if (!slot || slot.deleted_at) return { entry: null, label: '' }
    // Stamped after the order stored now: another tab's newer order never outranks this one.
    hlcSeed(slot._clock?.task_ids?.ts ?? 0)
    return run(await compute(slot))
  }))
}

async function run(batch: SlotBatch): Promise<SlotResult> {
  if ('error' in batch) return { error: batch.error }
  if (!batch.changes.length) return { entry: null, label: '' }
  await getDeviceId()
  const entry = await applyBatch(batch.changes, { source: 'action', label: batch.label })
  return { entry, label: batch.label }
}

/** Adds a task to a slot as one undoable batch (design D3), or answers why not. */
export async function addTaskToSlot(slotId: string, taskId: string, zone?: string): Promise<SlotResult> {
  // One slot-list write at a time, with activity schedulings too (lib/slotLock).
  return withSlotLock(async () => {
    const [slot, task, slots, memberships] = await Promise.all([db.slots.get(slotId), db.tasks.get(taskId), db.slots.toArray(), membershipMap()])
    if (!slot || slot.deleted_at || !slot.date || !task || task.deleted_at) return { entry: null, label: '' }
    return run(await refuseTakenDate(addChanges(slot, task, localDueOf(task.due, zone), slots, canEditTask(task, memberships)), task.id))
  })
}

/** Places a task in a slot's list before another (or at its end) as one undoable batch (fork: today-slot-rows D5). */
export async function placeTaskInSlot(slotId: string, taskId: string, before: string | null, zone?: string): Promise<SlotResult> {
  // One slot-list write at a time, with activity schedulings too (lib/slotLock).
  return withSlotLock(async () => {
    const [slot, task, slots, memberships] = await Promise.all([db.slots.get(slotId), db.tasks.get(taskId), db.slots.toArray(), membershipMap()])
    if (!slot || slot.deleted_at || !slot.date || !task || task.deleted_at) return { entry: null, label: '' }
    return run(await refuseTakenDate(placeChanges(slot, task, localDueOf(task.due, zone), slots, canEditTask(task, memberships), before), task.id))
  })
}

/**
 * A placement that would date a repeating task onto one of its done, skipped or moved
 * occurrences is refused before either the task or the slot is written (series-dates).
 */
async function refuseTakenDate(batch: SlotBatch, taskId: string): Promise<SlotBatch> {
  if ('error' in batch) return batch
  const due = batch.changes.find((c) => c.entity === 'task' && c.entityId === taskId && 'due' in c.patch)?.patch.due as Due | undefined
  const refused = due ? await seriesDateRefusal(taskId, due) : null
  return refused ? { error: refused } : batch
}

/** Takes a task out of the slot with id `slotId`, keeping its date (fork: today-slot-rows D5). */
export async function takeOutOfSlotById(slotId: string, taskId: string): Promise<SlotResult> {
  const slot = await db.slots.get(slotId)
  return slot && !slot.deleted_at ? takeOutOfSlot(slot, taskId) : { entry: null, label: '' }
}

/**
 * Puts a habit instance of the slot's day in the slot (habit-times D4) as one undoable batch:
 * its record written `open` first when it has none, so the id exists, then its id at the end
 * of the slot's list and out of the day's other slots. Nothing for a habit without instances
 * or a time it does not have that day.
 */
export async function addInstanceToSlot(slotId: string, seriesId: string, time: string): Promise<SlotResult> {
  // One slot-list write at a time, with activity schedulings too (lib/slotLock).
  return withSlotLock(async () => {
    const [slot, series, slots] = await Promise.all([db.slots.get(slotId), db.tasks.get(seriesId), db.slots.toArray()])
    if (!slot || slot.deleted_at || !slot.date || !series || series.deleted_at) return { entry: null, label: '' }
    const reminders = (await db.reminders.where('task_id').equals(seriesId).toArray()).filter((r) => !r.deleted_at)
    const times = habitTimesOf(series, reminders)
    const target = hasInstances(series, times)
      ? dayInstances(seriesId, slot.date, times, await db.habitInstances.where('series_id').equals(seriesId).toArray()).find((i) => i.time === time)
      : undefined
    if (!target) return { entry: null, label: '' }
    // The slot-list write of adding a task; dated on the slot's day already, it writes no task change.
    const added = addChanges(slot, { id: target.id, due: { date: slot.date } }, { date: slot.date }, slots, true)
    if ('error' in added) return added
    const record: ProposedChange[] = !target.record || target.record.deleted_at ? [{ ...planInstance(target, seriesId, slot.date, {}, Date.now()), create: !target.record }] : []
    return run({ changes: [...record, ...added.changes], label: added.label })
  })
}

/** Takes a habit instance out of a slot (habit-times D4); its record stays, the instance goes back to its time. */
export async function takeInstanceOutOfSlot(slotId: string, id: string): Promise<SlotResult> {
  const slot = await db.slots.get(slotId)
  return slot && !slot.deleted_at && slot.task_ids?.includes(id) ? takeOutOfSlot(slot, id) : { entry: null, label: '' }
}

/** Moves a slot (and its tasks' dates) as one undoable batch. */
export async function moveSlot(view: SlotView, date: string, start: number): Promise<SlotResult> {
  // Under the slot lock, from the slot and its tasks as stored now: a task a scheduling listed a moment
  // ago moves with it, and a move never reads a date another write changed (lib/slotLock).
  return withSlotLock(async () => {
    const slot = await db.slots.get(view.slot.id)
    if (!slot || slot.deleted_at || !slot.date) return { entry: null, label: '' }
    // The day's slots as the calendar draws them: a task listed in two belongs to the first created.
    const day = (await db.slots.where('date').equals(slot.date).toArray())
    const ids = [...new Set(day.flatMap((x) => x.task_ids ?? []))]
    // Only tasks the calendar may show (its workspace, not in the Trash): a listed task of another
    // workspace keeps its date; one just put in the slot within it moves along.
    const read = (await db.tasks.bulkGet(ids)).filter((x): x is Task => !!x)
    const stored = new Map((await (await import('./allWorkspaces')).inCalendarScope(read)).map((x) => [x.id, x]))
    // Which slot holds a task is read in the viewer's zone, as the calendar reads it; the move writes from the stored task.
    const local = new Map([...stored].map(([id, x]) => [id, x.due ? { ...x, due: localDueOf(x.due) } : x]))
    const now = slotsOnDate(day, slot.date, local).find((v) => v.slot.id === slot.id)
    const own = (xs: readonly Task[] = []) => xs.map((x) => stored.get(x.id)!)
    return run(moveChanges({ ...view, slot, open: own(now?.open), done: own(now?.done) }, date, start, await membershipMap()))
  })
}

/** Changes a slot's length (15-minute steps) as one undoable batch. */
export async function resizeSlot(slot: Slot, minutes: number): Promise<SlotResult> {
  const next = clampSlotMinutes(minutes)
  if (next === slot.minutes) return { entry: null, label: '' }
  return run({ changes: [{ entity: 'slot', entityId: slot.id, patch: { minutes: next } }], label: t('{slot} resized', { slot: slotName(slot) }) })
}

/** Takes a task out of a slot, optionally giving it a time, as one undoable batch. */
export async function takeOutOfSlot(slot: Slot, taskId: string, due?: Due | null): Promise<SlotResult> {
  // Under the slot lock, from the list as stored now: a removal never restores or drops another write's task.
  return withSlotLock(async () => {
    const current = await db.slots.get(slot.id)
    if (!current || current.deleted_at) return { entry: null, label: '' }
    return run(takeOutChanges(current, taskId, due))
  })
}

/** Renames or recolours a slot as one undoable batch. */
/** The longest slot note kept (fork: slot-dialog), in code points as the server counts them. */
export const MAX_SLOT_NOTE = 4000

/** A note cut to MAX_SLOT_NOTE code points: never inside a surrogate pair, and the server's count. */
export function clipSlotNote(note: string): string {
  const points = [...note]
  return points.length > MAX_SLOT_NOTE ? points.slice(0, MAX_SLOT_NOTE).join('') : note
}

/**
 * Puts the tasks a person sees in a slot in the order `visible` gives, as one undoable step
 * (fork: slot-dialog). Reads the slot as stored now: the ids it holds that `visible` does not
 * name (hidden from this viewer, or added since) keep their places; ids gone since are skipped.
 */
/** `order` with `id` moved to just before `before` (null: the end). */
export function moveBefore(order: readonly string[], id: string, before: string | null): string[] {
  if (before === id) return [...order] // dropped just after the row above: where it already is
  const rest = order.filter((x) => x !== id)
  const i = before ? rest.indexOf(before) : -1
  return i < 0 ? [...rest, id] : [...rest.slice(0, i), id, ...rest.slice(i)]
}

/** Moves `id` one place up or down among the `visible` tasks of the slot, against the order stored now (fork: slot-dialog). */
export function stepInSlot(slotId: string, id: string, delta: -1 | 1, visible: readonly string[]): Promise<SlotResult> {
  const shown = new Set(visible)
  return runFresh(slotId, (slot) => {
    const order = (slot.task_ids ?? []).filter((x) => shown.has(x))
    const i = order.indexOf(id), j = i + delta
    if (i < 0 || j < 0 || j >= order.length) return { changes: [], label: '' }
    return reorderChanges(slot, moveBefore(order, id, delta < 0 ? order[j] : order[j + 1] ?? null))
  })
}

/**
 * A dragged row dropped beside `target` (after it, or before), applied to the slot's order as stored
 * now among the `visible` rows: a reorder synced meanwhile stays, and hidden rows keep their places.
 */
export function dropInSlot(slotId: string, id: string, target: string, after: boolean, visible: readonly string[]): Promise<SlotResult> {
  const shown = new Set(visible)
  return runFresh(slotId, (slot) => {
    const order = (slot.task_ids ?? []).filter((x) => shown.has(x))
    if (!order.includes(id) || !order.includes(target) || id === target) return { changes: [], label: '' }
    const before = after ? order[order.indexOf(target) + 1] ?? null : target
    return reorderChanges(slot, moveBefore(order, id, before))
  })
}

function reorderChanges(slot: Slot, visible: readonly string[]): SlotBatch {
  const list = slot.task_ids ?? []
  const want = visible.filter((id) => list.includes(id))
  const named = new Set(want)
  let k = 0
  const next = list.map((id) => (named.has(id) ? want[k++] : id))
  if (next.every((id, i) => id === list[i])) return { changes: [], label: '' }
  return { changes: [{ entity: 'slot', entityId: slot.id, patch: { task_ids: next } }], label: t('Reordered {slot}', { slot: slotName(slot) }) }
}

export async function editSlot(slot: Slot, patch: { title?: string; color?: string; note?: string }): Promise<SlotResult> {
  const clean: Record<string, unknown> = {}
  if (patch.note !== undefined && clipSlotNote(patch.note.trim()) !== (slot.note ?? '')) clean.note = clipSlotNote(patch.note.trim())
  if (patch.title !== undefined && patch.title.trim().slice(0, MAX_SLOT_TITLE) !== slot.title) clean.title = patch.title.trim().slice(0, MAX_SLOT_TITLE)
  if (patch.color !== undefined && patch.color !== slot.color) clean.color = patch.color
  if (!Object.keys(clean).length) return { entry: null, label: '' }
  return run({ changes: [{ entity: 'slot', entityId: slot.id, patch: clean }], label: t('Slot changed') })
}

// Note saves of one slot, one after another (fork: slot-dialog): each compares with the note the
// one before it stored, so a clear typed before the live note caught up is never taken for no change.
const noteSaves = new Map<string, Promise<unknown>>()

/** Saves a slot's note after the slot's earlier note saves, against the stored note. */
export function saveSlotNote(id: string, note: string): Promise<SlotResult & { clock?: number }> {
  const next = (noteSaves.get(id) ?? Promise.resolve()).catch(() => {}).then(async () => {
    await getDeviceId()
    // The read, the write, its Undo entry and the clock returned in one transaction: a note synced
    // meanwhile lands before or after all of them, never between.
    return db.transaction('rw', db.tables, async () => {
      const slot = await db.slots.get(id)
      if (!slot || slot.deleted_at) throw new Error(t('This slot is gone.'))
      // Stamped after the note stored now: another tab's newer save or sync never outranks this one.
      hlcSeed(slot._clock?.note?.ts ?? 0)
      const r = await editSlot(slot, { note })
      // The note's clock as stored: a later synced note reaches it or passes it.
      return { ...r, clock: (await db.slots.get(id))?._clock?.note?.ts }
    })
  })
  noteSaves.set(id, next)
  void next.catch(() => {}).finally(() => { if (noteSaves.get(id) === next) noteSaves.delete(id) })
  return next
}

/** Deletes a slot (a tombstone) as one undoable batch; its tasks keep their date without a time. */
export async function deleteSlot(slot: Slot, now = Date.now()): Promise<SlotResult> {
  if (slot.deleted_at) return { entry: null, label: '' }
  return run({ changes: [{ entity: 'slot', entityId: slot.id, patch: { deleted_at: now }, base: { deleted_at: null } }], label: t('Slot deleted') })
}

export interface NewSlot {
  date: string
  start: string
  minutes?: number
  title?: string
  color?: string
}

/** Creates a slot as one undoable batch and returns its id with the undo entry. */
export async function createSlot(input: NewSlot, now = Date.now()): Promise<{ id: string; entry: AssistantUndo | null; label: string }> {
  const id = uuid()
  await getDeviceId()
  const label = t('Slot created')
  const entry = await applyBatch([{
    entity: 'slot', entityId: id, create: true,
    patch: {
      title: (input.title ?? '').trim().slice(0, MAX_SLOT_TITLE), date: input.date, start: input.start,
      minutes: clampSlotMinutes(input.minutes ?? DEFAULT_SLOT_MINUTES), task_ids: [], color: input.color ?? SLOT_DEFAULTS.color, created_at: now, deleted_at: null,
    },
  }], { source: 'action', label })
  return { id, entry, label }
}

/**
 * Where New slot goes (design "Create slots"): the first free quarter hour at or
 * after `from` on the day, around the busy intervals, for `length` minutes; the
 * next quarter hour when nothing is free.
 */
export function nextFreeStart(from: number, busy: readonly { start: number; end: number }[], length = DEFAULT_SLOT_MINUTES): number {
  const first = Math.min(DAY_MINUTES - SLOT_MINUTES, Math.ceil(from / SLOT_MINUTES) * SLOT_MINUTES)
  return fitInFrame({ start: first, end: DAY_MINUTES }, busy, length) ?? first
}

/** The busy intervals of a day from local rows: timed open tasks and live slots (events are added by the grid). */
export async function busyOn(date: string, zone?: string): Promise<{ start: number; end: number }[]> {
  const [rows, slots] = await Promise.all([db.tasks.toArray(), db.slots.toArray()])
  const out: { start: number; end: number }[] = []
  // A kept subtask is not on the calendar (keep-open-subtasks D3).
  for (const task of withoutKept(rows)) {
    if (task.deleted_at || task.completed_at || !task.due?.time) continue
    const due = localDueOf(task.due, zone)
    const start = clockMinutes(due.time)
    if (due.date !== date || start === null) continue
    out.push({ start, end: start + (task.estimate_minutes || 30) })
  }
  for (const s of liveSlots(slots)) {
    if (s.date !== date) continue
    const start = clockMinutes(s.start)!
    out.push({ start, end: start + s.minutes })
  }
  return out
}

/** A new slot whose title the grid opens for editing (design "Create slots"): its id, or null. */
export const slotTitleRequest = createStore<string | null>('slotTitleRequest', null)
