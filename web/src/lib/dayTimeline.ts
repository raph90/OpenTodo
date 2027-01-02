// Today as one day (OpenSpec change today-timeline): the habits and calendar events
// that have a place in the day sit among Today's tasks, and Up next looks at all three.
//
// Pure and separate from the task grouping on purpose (D1): `listGroups` keeps laying out
// tasks only, so selection, drags, manual order and counts never meet a row that is not a
// task; `placeDayEntries` then gives each group the entries that belong in it, each anchored
// before a task row (or at the group's end). The screen draws an entry where it is anchored.
import { formatTime, type EventBlock } from './calendar'
import { localDueOf } from './dates'
import { dayPartOf, partOfTime, type DayPart } from './dayParts'
import { instanceId } from './habitInstances'
import { todayDayGroup, TODAY_DAY_KEYS, type ListGroup } from './listGroups'
import type { SlotView } from './slots'
import type { Task } from './types'

/** A non-task item with a place in the day (D2): a timed calendar event, or a habit with a time or a part of the day. */
export type DayEntry =
  | { kind: 'event'; key: string; time: string; end: string; block: EventBlock }
  /** `slot`: the calendar slot whose time range holds the habit's time, drawn under its row (fork: habits-in-slots). */
  /** `instanceTime`: the set time of the habit instance it stands for (habit-times D6); `time` is where it stands (moved or set). */
  | { kind: 'habit'; key: string; time: string | null; part: DayPart | null; kept: boolean; task: Task; slot?: string; instanceTime?: string }
  /** A calendar slot of the day, its tasks gathered under it (fork: today-slot-rows D2). */
  | { kind: 'slot'; key: string; time: string; end: string; view: SlotView }

/** An entry in its group: drawn before the row of task `before`, or after the group's last row when null. */
export interface PlacedEntry {
  entry: DayEntry
  before: string | null
}

/** Sorts after every time of the day: an untimed task or a habit with only a part (as compareDueWithParts does). */
const LAST = '99:99'

/**
 * The habits that join the list (D2): those with a due time today or a part of the day of their
 * own. The others stay in the strip. `kept` holds the ids of the habits kept today.
 */
/** A habit's reminder times and how many of them today already covers (fork: habit-reminder-instances). */
export interface HabitInstances {
  /** The habit's reminder times, "HH:MM", in order; two or more make one entry each. */
  moved?: (id: string, time: string) => string
  /** Whether a time was placed or moved today, even to the time it had: it then sits by that time, not its own part (habit-place-part). */
  placed?: (id: string, time: string) => boolean
  timesOf: (habit: Task) => readonly string[]
  /** How many of those times are done today: an amount habit's steps so far; 0 otherwise. */
  doneOf: (habit: Task) => number
  /**
   * A habit made of instances (habit-times D3): today's pending ones, each its set time and the
   * time it stands at (moved or set), in day order; undefined for any other habit.
   */
  pendingOf?: (habit: Task) => readonly { time: string; at: string }[] | undefined
}

export function habitEntries(habits: readonly Task[], kept: ReadonlySet<string>, instances?: HabitInstances): DayEntry[] {
  const out: DayEntry[] = []
  for (const task of habits) {
    const time = localDueOf(task.due)?.time ?? null
    const part = dayPartOf(task)
    // A habit made of instances: an entry per pending one at its time, keyed by its set time (habit-times D6).
    // Placed today, an entry sits in the part of its time; without the records, a moved time is the sign.
    const placedAt = (set: string, to: string | null) => (instances?.placed ? instances.placed(task.id, set) : to !== set)
    const pending = instances?.pendingOf?.(task)
    if (pending) {
      for (const p of pending) out.push({ kind: 'habit', key: `habit:${task.id}@${p.time}`, time: p.at, part: placedAt(p.time, p.at) ? null : part, kept: false, task, instanceTime: p.time })
      continue
    }
    // Several reminder times: an entry at each, less those already done (fork: habit-reminder-instances).
    const times = instances ? [...instances.timesOf(task)].sort() : []
    if (times.length >= 2) {
      const done = Math.max(0, Math.floor(instances!.doneOf(task)))
      for (const at of times.slice(done)) {
        const to = instances?.moved?.(task.id, at) ?? at
        out.push({ kind: 'habit', key: `habit:${task.id}@${at}`, time: to, part: placedAt(at, to) ? null : part, kept: false, task })
      }
      continue
    }
    // An untimed habit placed today stands at its placed time (today-habit-deck D3); a timed one moved today at its new time.
    const at = time ? (instances?.moved ? instances.moved(task.id, time) : time) : instances?.moved?.(task.id, '') || null
    // Placed or moved today, it sits in the part of its new time, timed or not; its own part stays for other days (habit-place-part).
    const placed = !!at && placedAt(time ?? '', at)
    if (at || part) out.push({ kind: 'habit', key: `habit:${task.id}`, time: at, part: placed ? null : part, kept: kept.has(task.id), task })
  }
  return out
}

/** Today's timed calendar events as entries (D2); all-day events stay above the list. */
export function eventEntries(blocks: readonly EventBlock[]): DayEntry[] {
  return blocks.map((block) => ({ kind: 'event', key: `event:${block.id}`, time: formatTime(block.start), end: formatTime(block.end), block }))
}

/**
 * The day group an entry belongs in (D3), as Today places a task: with day parts on, its own
 * part, else the part of its time; without them, This Evening for an evening habit and the
 * Today group for everything else.
 */
export function entryPart(entry: DayEntry, parts: boolean): DayPart | 'none' {
  if (entry.kind === 'habit') {
    if (!parts) return entry.part === 'evening' ? 'evening' : 'none'
    // A time gives the part (part-from-time); a part-only habit keeps its own.
    return entry.time ? partOfTime(entry.time) : entry.part ?? 'none'
  }
  return parts ? partOfTime(entry.time) : 'none'
}

/** Entries in day order: by time (a part-only habit after the timed ones), events before habits at the same time, then by title. */
function compareEntries(a: DayEntry, b: DayEntry): number {
  const ta = a.time ?? LAST
  const tb = b.time ?? LAST
  if (ta !== tb) return ta < tb ? -1 : 1
  if (a.kind !== b.kind) return a.kind === 'event' ? -1 : 1
  return title(a).localeCompare(title(b))
}

const title = (e: DayEntry) => (e.kind === 'event' ? e.block.event.summary ?? '' : e.kind === 'slot' ? e.view.slot.title ?? '' : e.task.title)

/** Today's groups in drawing order; a created group goes before the first existing group that follows it. */
const GROUP_ORDER = ['focus', 'earlier', 'today', 'morning', 'afternoon', 'evening', 'blocked', 'waiting', 'done']
const rank = (key: string) => {
  const i = GROUP_ORDER.indexOf(key)
  return i < 0 ? GROUP_ORDER.length : i
}

/**
 * Gives Today's day groups the entries that belong in them (D3, D4). Within a group an entry is
 * drawn before the first top-level task whose time is later than its own, so the group reads in
 * time order; a task's time is `timeOf(task)` (its due time, or its calendar slot's start). A part
 * with entries and no tasks gets its group, made as Today makes it. Groups that are not day groups
 * (Earlier, Blocked, Waiting, Done) are left alone. Returns `groups` itself when there is nothing to place.
 */
export function placeDayEntries(groups: ListGroup[], entries: readonly DayEntry[], o: { today: string; parts: boolean; timeOf: (task: Task) => string | null }): ListGroup[] {
  if (entries.length === 0) return groups
  const byPart = new Map<string, DayEntry[]>()
  for (const entry of [...entries].sort(compareEntries)) {
    // An instance put in a slot goes in the slot's group, whatever its time (habit-times D4).
    const id = listedId(entry, o.today)
    const key = (id ? groups.find((g) => slotListing(g, id)) : undefined)?.key ?? TODAY_DAY_KEYS[entryPart(entry, o.parts)]
    byPart.set(key, [...(byPart.get(key) ?? []), entry])
  }
  const out = [...groups]
  for (const [key, list] of byPart) {
    let i = out.findIndex((g) => g.key === key)
    if (i < 0) {
      const part = (Object.keys(TODAY_DAY_KEYS) as (DayPart | 'none')[]).find((p) => TODAY_DAY_KEYS[p] === key)!
      // The Today group is unnamed only when it is the day's one group.
      const created = todayDayGroup(part, [], { today: o.today, parts: o.parts, heading: part === 'none' && out.length === 0 ? null : undefined })
      i = out.findIndex((g) => rank(g.key) > rank(key))
      if (i < 0) i = out.length
      out.splice(i, 0, created)
    }
    out[i] = { ...out[i], entries: [...(out[i].entries ?? []), ...anchor(out[i], list, o.timeOf, o.today)] }
  }
  return out
}

/** Each entry before the first top-level row that is later in the day, else at the end. */
function anchor(g: ListGroup, entries: DayEntry[], timeOf: (task: Task) => string | null, today: string): PlacedEntry[] {
  // A slot's rows stand at the slot's start: only the first is an anchor, before the slot row (fork: today-slot-rows).
  const slotStart = new Map((g.entries ?? []).flatMap((e) => (e.entry.kind === 'slot' ? [[e.entry.view.slot.id, e.entry.time] as const] : [])))
  const tops = g.rows.filter((r, i) => r.depth === 0 && !r.contextual && (!r.slot || g.rows.findIndex((x) => x.slot === r.slot) === i))
    .map((r) => ({ id: r.task.id, time: (r.slot ? slotStart.get(r.slot) : null) ?? timeOf(r.task) ?? LAST }))
  return entries.map((entry) => {
    // The slot that lists the instance first (habit-times D4), else the slot its time falls in (habits-in-slots).
    const id = listedId(entry, today)
    const home = entry.kind === 'habit' ? (id ? slotListing(g, id) : undefined) ?? slotHolding(g, entry.time) : undefined
    if (home && home.entry.kind === 'slot') return { entry: { ...entry, slot: home.entry.view.slot.id }, before: home.before }
    return { entry, before: tops.find((r) => r.time > (entry.time ?? LAST))?.id ?? null }
  })
}

/** The id a slot would list for an instance entry (habit-times D4), or null for any other entry. */
function listedId(entry: DayEntry, today: string): string | null {
  return entry.kind === 'habit' && entry.instanceTime ? instanceId(entry.task.id, today, entry.instanceTime) : null
}

/** The group's slot whose list holds the instance id `id` (habit-times D4). */
function slotListing(g: ListGroup, id: string): PlacedEntry | undefined {
  return g.entries?.find(({ entry: e }) => e.kind === 'slot' && e.view.instanceIds.includes(id))
}

/** The group's slot whose range holds `time`, from its start up to its end (fork: habits-in-slots); a slot ending at midnight runs to the day's end. */
function slotHolding(g: ListGroup, time: string | null): PlacedEntry | undefined {
  if (!time) return undefined
  return g.entries?.find(({ entry: e }) => e.kind === 'slot' && e.time <= time && (e.end <= e.time || time < e.end))
}

/** What Up next shows (D5): a task, a habit or an event, with its time (null for an untimed task). */
export type UpNext =
  | { kind: 'task'; time: string | null; task: Task }
  | { kind: 'habit'; time: string; task: Task }
  | { kind: 'event'; time: string; block: EventBlock }

/**
 * The next thing of the day (D5): of today's open timed tasks, the habits not yet kept and the
 * events, the earliest whose time is now or later; when every time has passed, the first of
 * today's untimed open tasks in the list's order. `now` is the wall time, `HH:MM`.
 */
export function upNext(open: readonly Task[], entries: readonly DayEntry[], today: string, now: string): UpNext | null {
  const candidates: UpNext[] = []
  for (const task of open) {
    const due = localDueOf(task.due)
    if (due?.date === today && due.time) candidates.push({ kind: 'task', time: due.time, task })
  }
  for (const e of entries) {
    if (e.kind === 'event') candidates.push({ kind: 'event', time: e.time, block: e.block })
    else if (e.kind === 'habit' && !e.kept && e.time) candidates.push({ kind: 'habit', time: e.time, task: e.task })
  }
  const ahead = candidates.filter((c) => c.time! >= now).sort((a, b) => (a.time! < b.time! ? -1 : a.time! > b.time! ? 1 : 0))
  if (ahead.length) return ahead[0]
  const untimed = open.find((task) => { const due = localDueOf(task.due); return due?.date === today && !due.time })
  return untimed ? { kind: 'task', time: null, task: untimed } : null
}
