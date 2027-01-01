// Goal plans (fork change goal-plans, design D1, D5): a goal's plan is the tasks
// carrying its id in `plan_goal_id`, each on its due date. This module is pure: it
// says whether each planned item was kept, missed or is still pending, lays the
// plan out in weeks, and scores how closely it was kept. It never changes the
// goal's own progress.
import { addDaysISO } from './dates'
import { recordOutcome } from './habits'
import { isOccurrenceRecord } from './recurring'
import type { Task } from './types'
import type { LinkedPlan, PlanCircle, SectorItem } from './goalPlanLinks'

export type PlanStatus = 'kept' | 'missed' | 'pending' | 'excluded'

export interface PlanContext {
  parents?: ReadonlyMap<string, readonly string[]>
  today: string
  /** The logical day of an instant, in the user's zone. */
  dayOf: (ms: number) => string
  /** The away period, when one is set: a skipped check-in inside it counts as neither kept nor missed. */
  away?: { from: string; to: string } | null
  /** Ids of habits: a habit's check-in counts for its own day, whenever it was ticked. */
  habits?: ReadonlySet<string>
  avoid?: ReadonlySet<string>
}

/** The day a planned item is on: its due date, or null when it has none. */
export const planDay = (task: Pick<Task, 'due'>): string | null => task.due?.date ?? null

/**
 * Whether a planned item was kept (design D5). A habit's check-in counts for its own day,
 * whenever it was ticked (a check-in filled in later records that day); anything else,
 * a repeating task's occurrence included, counts when done on or before its day.
 */
export function planStatus(task: Task, ctx: PlanContext): PlanStatus {
  const day = planDay(task)
  if (task.completed_at && (task.slipped || task.failed)) return 'missed'
  if (task.series_id && ctx.avoid?.has(task.series_id)) {
    if (task.completed_at && task.skipped) return 'excluded'
    return day && day <= ctx.today ? 'kept' : 'pending'
  }
  if (task.completed_at && task.skipped) {
    const away = ctx.away && day && ctx.away.from <= day && day <= ctx.away.to
    return away ? 'excluded' : 'missed'
  }
  if (task.completed_at && day) {
    if ((isOccurrenceRecord(task) && !!task.series_id && !!ctx.habits?.has(task.series_id)) || ctx.dayOf(task.completed_at) <= day) return 'kept'
    return 'missed'
  }
  if (task.completed_at) return 'kept'
  return day && day < ctx.today ? 'missed' : 'pending'
}

/** A planned habit check-in's day, as the habit's own screens mark it (goal-plan-check-ins). */
export type CheckInMark = 'done' | 'tiny' | 'skipped' | 'failed' | 'slipped' | 'open'

/** The day mark of a planned habit check-in, or null when the item is not one (a task, an activity, a repeating task's occurrence). */
export function checkInMark(task: Task, ctx: Pick<PlanContext, 'habits' | 'avoid'>): CheckInMark | null {
  if (!isOccurrenceRecord(task) || !task.series_id || !ctx.habits?.has(task.series_id)) return null
  if (!task.completed_at) return 'open'
  return recordOutcome(task, ctx.avoid?.has(task.series_id))
}

/**
 * Kept ÷ everything planned (kept, missed and still to come) as a whole percentage, or null
 * while nothing is planned (goal-plan-pie-planned): a week planned ahead starts at 0%.
 */
export function planScore(statuses: readonly PlanStatus[]): number | null {
  let kept = 0, counted = 0
  for (const s of statuses) {
    if (s === 'excluded') continue
    counted++
    if (s === 'kept') kept++
  }
  return counted ? Math.round((kept / counted) * 100) : null
}

export interface PlanItem {
  task: Task
  day: string | null
  status: PlanStatus
  /** Shown because of the goal's links, not planned by hand (goal-plan-linked-items): no Remove from plan. */
  linked?: boolean
  /** A task's start date: drawn with a start icon, never counted. */
  start?: boolean
  /** A linked habit's day with no record yet: `task` stands in for it, and a choice writes the day as Habits does. */
  standIn?: boolean
  /** Counted by its habit's circles instead (a planned check-in of a habit done n times a period). */
  uncounted?: boolean
}

export interface PlanWeek {
  /** Numbered from the plan's first week, from 1. */
  n: number
  start: string
  end: string
  days: { date: string; items: PlanItem[] }[]
  /** Linked habits' circles for this week, and the week's time-sector tasks (goal-plan-linked-items). */
  circles: PlanCircle[]
  sector: SectorItem[]
  kept: number
  counted: number
  score: number | null
}

export interface GoalPlanView {
  weeks: PlanWeek[]
  /** Monthly habits' circles and month (and quarter) sector tasks, placed by planMonths. */
  monthCircles: PlanCircle[]
  monthSector: SectorItem[]
  /** Items after the end date's week. */
  after: PlanItem[]
  /** Items with the plan tag but no due date. */
  noDay: PlanItem[]
  kept: number
  counted: number
  score: number | null
}

type Planned = Pick<Task, 'plan_goal_id' | 'plan_goal_ids'>

/**
 * The goals whose plans a task is on (goal-plan-goals D1): `plan_goal_id` first, then
 * `plan_goal_ids`, each once. A task on any plan always has `plan_goal_id`.
 */
export function planGoals(task: Planned, parents?: PlanContext['parents']): string[] {
  if (!task.plan_goal_id) return []
  const ids = new Set([task.plan_goal_id, ...(task.plan_goal_ids ?? [])])
  // Only readers pass parents. Moving or removing a task uses its direct assignments.
  if (parents) for (const id of ids) for (const parent of parents.get(id) ?? []) ids.add(parent)
  return [...ids]
}

/** Whether a task is on a goal's plan. */
export const onPlanOf = (task: Planned, goalId: string): boolean => planGoals(task).includes(goalId)

/** The patch that puts a task on a goal's plan as well as on the plans it is on. */
export function withGoal(task: Planned, goalId: string): Partial<Task> {
  const goals = planGoals(task)
  if (!goals.length) return { plan_goal_id: goalId, plan_goal_ids: [] }
  return goals.includes(goalId) ? {} : { plan_goal_ids: [...goals.slice(1), goalId] }
}

/** The patch that takes a task off one goal's plan and keeps it on the others: the next goal takes the first place. */
export function withoutGoal(task: Planned, goalId: string): Partial<Task> {
  const rest = planGoals(task).filter((g) => g !== goalId)
  return { plan_goal_id: rest[0] ?? null, plan_goal_ids: rest.slice(1) }
}

/** The tasks on a goal's plan: live, carrying its id. */
export function planTasks(goalId: string, tasks: Iterable<Task>, parents?: PlanContext['parents']): Task[] {
  const out: Task[] = []
  for (const t of tasks) if (!t.deleted_at && planGoals(t, parents).includes(goalId)) out.push(t)
  return out
}

/**
 * Whether a planned check-in is counted by circles shown with it instead of its own row: only
 * where those circles, of its habit, cover its day (PR 202 review).
 */
/** A circle's identity across goals: its lineage's root, not the piece a goal's window starts in (PR 203 review). */
export const circleKey = (c: PlanCircle) => `${c.lineage[0]?.id ?? c.series.id}|${c.period}|${c.from}|${c.index}`

function coveredBy(circles: readonly PlanCircle[]): (task: Task, day: string | null) => boolean {
  if (!circles.length) return () => false
  return (task, day) => !!day && !!task.series_id && isOccurrenceRecord(task)
    && circles.some((c) => c.from <= day && day <= c.to && c.lineage.some((p) => p.id === task.series_id))
}

/** Anything scored on a plan: items (start rows and circle-counted check-ins aside), circles and sector tasks. */
type Scored = Pick<PlanItem, 'status' | 'start' | 'uncounted'>

function tally(items: readonly Scored[]) {
  const statuses = items.filter((i) => !i.start && !i.uncounted).map((i) => i.status)
  const kept = statuses.filter((s) => s === 'kept').length
  const counted = statuses.filter((s) => s !== 'excluded').length
  return { kept, counted, score: planScore(statuses) }
}

/**
 * A goal's plan laid out by week (design D1): from the week of its earliest item, or
 * this week when that is earlier (the end date's week when the goal has ended), to the
 * week holding the end date. `weekStartOf` gives the first day of a date's week.
 */
export function goalPlan(endDate: string, tasks: readonly Task[], ctx: PlanContext, weekStartOf: (iso: string) => string, linked?: LinkedPlan): GoalPlanView {
  const covered = coveredBy(linked?.circles ?? [])
  const planned = tasks.map((task): PlanItem => {
    const day = planDay(task)
    return { task, day, status: planStatus(task, ctx), ...(covered(task, day) ? { uncounted: true } : {}) }
  })
  // A planned item wins over its linked twin: it shows once, with its menu (goal-plan-linked-items D3).
  const ids = new Set(tasks.map((t) => t.id))
  const items = [...planned, ...(linked?.items.filter((i) => i.start || !ids.has(i.task.id)) ?? [])]
  const sectorItems = linked?.sector.filter((s) => !ids.has(s.task.id)) ?? []
  const circles = linked?.circles ?? []
  const last = weekStartOf(endDate)
  const now = weekStartOf(ctx.today)
  let first = now <= last ? now : last
  const lastDay = addDaysISO(last, 6)
  const earlier = (day: string) => { if (day <= lastDay && weekStartOf(day) < first) first = weekStartOf(day) }
  for (const i of items) if (i.day) earlier(i.day)
  for (const c of circles) if (c.period === 'week') earlier(c.from)
  // Monthly circles and month sector tasks too, so an earlier month keeps its own heading (PR 202 review).
  // A month's heading is over the weeks starting in it: the first of those, not the week its first day is in.
  const monthWeek = (first: string) => { const w = weekStartOf(first); return w < first ? addDaysISO(w, 7) : w }
  for (const c of circles) if (c.period === 'month') earlier(monthWeek(c.from))
  for (const s of sectorItems) earlier(s.key.length === 10 ? s.key : monthWeek(`${s.key}-01`))
  const byDay = new Map<string, PlanItem[]>()
  for (const i of items) {
    if (!i.day) continue
    const list = byDay.get(i.day)
    if (list) list.push(i)
    else byDay.set(i.day, [i])
  }
  const weekCircles = group(circles.filter((c) => c.period === 'week'), (c) => weekStartOf(c.from))
  const weekSector = group(sectorItems.filter((s) => s.key.length === 10), (s) => weekStartOf(s.key))
  const weeks: PlanWeek[] = []
  for (let start = first, n = 1; start <= last; start = addDaysISO(start, 7), n++) {
    const end = addDaysISO(start, 6)
    const days = Array.from({ length: 7 }, (_, d) => addDaysISO(start, d)).map((date) => ({ date, items: byDay.get(date) ?? [] }))
    const wc = weekCircles.get(start) ?? [], ws = weekSector.get(start) ?? []
    weeks.push({ n, start, end, days, circles: wc, sector: ws, ...tally([...days.flatMap((d) => d.items), ...wc, ...ws]) })
  }
  const after = items.filter((i) => i.day && i.day > lastDay)
  const noDay = items.filter((i) => !i.day)
  const monthCircles = circles.filter((c) => c.period === 'month')
  const monthSector = sectorItems.filter((s) => s.key.length === 7)
  const shownWeeks = new Set(weeks.map((w) => w.start))
  // Items before the plan's first week cannot exist (it starts at the earliest), so every dated item is counted once.
  const scored = [...items.filter((i) => i.day), ...circles.filter((c) => c.period === 'month' || shownWeeks.has(weekStartOf(c.from))), ...sectorItems]
  return { weeks, after, noDay, monthCircles, monthSector, ...tally(scored) }
}

function group<T>(list: readonly T[], key: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const x of list) {
    const k = key(x)
    const l = out.get(k)
    if (l) l.push(x)
    else out.set(k, [x])
  }
  return out
}

/** A plan's months (goal-plan-months): each week under the month it starts in, with the month's kept, counted and score. */
export interface PlanMonth { month: string; weeks: PlanWeek[]; circles: PlanCircle[]; sector: SectorItem[]; kept: number; counted: number; score: number | null }

/**
 * Monthly habits' circles and month sector tasks go on their month's heading, or on the
 * nearest earlier month the plan shows when no week starts in theirs (goal-plan-linked-items).
 */
export function planMonths(weeks: readonly PlanWeek[], monthCircles: readonly PlanCircle[] = [], monthSector: readonly SectorItem[] = []): PlanMonth[] {
  const out: PlanMonth[] = []
  for (const w of weeks) {
    const month = w.start.slice(0, 7)
    let m = out.at(-1)
    if (m?.month !== month) out.push(m = { month, weeks: [], circles: [], sector: [], kept: 0, counted: 0, score: null })
    m.weeks.push(w)
  }
  const home = (key: string) => [...out].reverse().find((m) => m.month <= key) ?? out[0]
  for (const c of monthCircles) home(c.from.slice(0, 7))?.circles.push(c)
  for (const s of monthSector) home(s.key)?.sector.push(s)
  for (const m of out) {
    const own = tally([...m.circles, ...m.sector])
    m.kept = own.kept + m.weeks.reduce((n, w) => n + w.kept, 0)
    m.counted = own.counted + m.weeks.reduce((n, w) => n + w.counted, 0)
    m.score = m.counted ? Math.round((m.kept / m.counted) * 100) : null
  }
  return out
}

/** A Plan tab period's length (goal-plan-tab D2). */
export type PeriodLength = 'day' | 'week' | 'month'

/** A period: its first and last day, both included. */
export interface PlanRange { from: string; to: string }

const monthStart = (iso: string, by = 0) => {
  const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)) - 1 + by
  const d = new Date(Date.UTC(y, m, 1))
  return d.toISOString().slice(0, 10)
}

/** The day, the week (from `weekStartOf`) or the calendar month holding a date. */
export function periodOf(length: PeriodLength, iso: string, weekStartOf: (iso: string) => string): PlanRange {
  if (length === 'day') return { from: iso, to: iso }
  if (length === 'week') { const from = weekStartOf(iso); return { from, to: addDaysISO(from, 6) } }
  return { from: monthStart(iso), to: addDaysISO(monthStart(iso, 1), -1) }
}

/** A date in the period before (-1) or after (1) the one holding `iso`: its first day. */
export function stepPeriod(length: PeriodLength, iso: string, dir: -1 | 1, weekStartOf: (iso: string) => string): string {
  if (length === 'day') return addDaysISO(iso, dir)
  if (length === 'week') return addDaysISO(weekStartOf(iso), 7 * dir)
  return monthStart(iso, dir)
}

export interface PeriodGoal {
  goalId: string
  items: PlanItem[]
  /** Its linked habits' circles and its time-sector tasks whose whole period is in the range (goal-plan-linked-items). */
  circles: PlanCircle[]
  sector: SectorItem[]
  kept: number
  counted: number
  pending: number
}

export interface PlanPeriodView {
  /** The goals with items in the period, in the order given; an item shows under each of its goals. */
  goals: PeriodGoal[]
  /** The days with items, in order; an item on several plans shows once. */
  days: { date: string; items: PlanItem[] }[]
  /** Over the period's items, each once. */
  kept: number
  counted: number
  pending: number
  total: number
}

const byDay = (a: PlanItem, b: PlanItem) => (a.day! < b.day! ? -1 : a.day! > b.day! ? 1 : 0)

/** The goals' linked items for the Plan tab, and how a sector task's week is found. */
export interface PeriodLinks { byGoal: ReadonlyMap<string, LinkedPlan>; weekStartOf: (iso: string) => string }

const itemKey = (i: PlanItem) => `${i.task.id}|${i.day}|${i.start ? 's' : ''}`

/** Every listed goal's planned and linked items in a period (goal-plan-tab D2), judged by `planStatus`. */
/**
 * `extrasIn` is where circles and sector tasks are taken from when it differs from the days'
 * range: a week of Month cut by the month keeps its whole week's (PR 202 review).
 */
export function planPeriod(range: PlanRange, goalIds: readonly string[], tasks: Iterable<Task>, ctx: PlanContext, links?: PeriodLinks, extrasIn: PlanRange = range): PlanPeriodView {
  const listed = new Set(goalIds)
  const perGoal = new Map<string, PlanItem[]>()
  const all = new Map<string, PlanItem>()
  const planned = new Set<string>()
  // Each goal's planned tasks, wherever their day: a check-in moved on the Calendar keeps its
  // occurrence day as its linked twin's day, so the twin is matched by id (PR 202 review).
  const plannedAny = new Set<string>()
  const plannedItems = new Map<string, PlanItem>()
  const add = (g: string, item: PlanItem) => {
    const key = itemKey(item)
    const shared = all.get(key) ?? item
    all.set(key, shared)
    const list = perGoal.get(g)
    if (!list) perGoal.set(g, [shared])
    else if (!list.includes(shared)) list.push(shared)
  }
  for (const task of tasks) {
    const day = planDay(task)
    if (task.deleted_at || !task.plan_goal_id) continue
    const goals = planGoals(task, ctx.parents).filter((g) => listed.has(g))
    if (goals.length) plannedAny.add(task.id)
    if (!goals.length || !day || day < range.from || day > range.to) continue
    planned.add(task.id)
    const item: PlanItem = { task, day, status: planStatus(task, ctx) }
    plannedItems.set(task.id, item)
    for (const g of goals) add(g, item)
  }
  const extras = new Map<string, { circles: PlanCircle[]; sector: SectorItem[] }>()
  const within = (from: string, to: string) => extrasIn.from <= from && to <= extrasIn.to
  for (const g of goalIds) {
    const l = links?.byGoal.get(g)
    if (!l) continue
    // A task planned on any listed goal shows once, on its planned day: a goal that links it
    // lists the planned item, wherever that day is (PR 202 and PR 203 reviews).
    // The planned copy is found before the day is checked: its day, not the occurrence's, counts.
    for (const i of l.items) {
      const p = !i.start && plannedAny.has(i.task.id) ? plannedItems.get(i.task.id) ?? null : i
      if (p?.day && p.day >= range.from && p.day <= range.to) add(g, p)
    }
    // A check-in planned on another goal and moved here from a day outside the window has no
    // linked copy to replace: it still belongs to each goal drawing its habit by day (PR 203 review).
    const drawn = new Map(l.habits.map((h) => [h.id, h]))
    for (const p of plannedItems.values()) {
      const h = p.task.series_id ? drawn.get(p.task.series_id) : undefined
      if (h && p.day && p.day >= h.from && p.day <= h.to) add(g, p)
    }
    const circles = l.circles.filter((c) => within(c.from, c.to))
    const sector = l.sector.filter((s) => {
      if (planned.has(s.task.id)) return false
      if (s.key.length === 10) { const from = links!.weekStartOf(s.key); return within(from, addDaysISO(from, 6)) }
      const m = periodOf('month', `${s.key}-01`, links!.weekStartOf)
      return within(m.from, m.to)
    })
    if (circles.length || sector.length) extras.set(g, { circles, sector })
  }
  // A planned check-in counts on its row unless circles shown with it cover its day (PR 202 review).
  const count = (items: readonly (Scored | PlanItem)[], circles: readonly PlanCircle[] = []) => {
    const covered = coveredBy(circles)
    const scored = items.filter((i) => !i.start && !i.uncounted && !('task' in i && covered(i.task, i.day)))
    const kept = scored.filter((i) => i.status === 'kept').length
    return { kept, counted: scored.filter((i) => i.status !== 'excluded').length, pending: scored.filter((i) => i.status === 'pending').length }
  }
  const goals = goalIds.flatMap((goalId) => {
    const items = perGoal.get(goalId)?.sort(byDay) ?? []
    const x = extras.get(goalId) ?? { circles: [], sector: [] }
    return items.length || x.circles.length || x.sector.length ? [{ goalId, items, ...x, ...count([...items, ...x.circles, ...x.sector], x.circles) }] : []
  })
  const list = [...all.values()].sort(byDay)
  const days: PlanPeriodView['days'] = []
  for (const i of list) {
    const last = days.at(-1)
    if (last?.date === i.day) last.items.push(i)
    else days.push({ date: i.day!, items: [i] })
  }
  // A circle or sector task on two goals' plans is one thing to do: counted once over the period.
  const uniq = <T,>(xs: T[], key: (x: T) => string) => [...new Map(xs.map((x) => [key(x), x])).values()]
  const circles = uniq([...extras.values()].flatMap((x) => x.circles), circleKey)
  const sector = uniq([...extras.values()].flatMap((x) => x.sector), (x) => x.task.id)
  return { goals, days, ...count([...list, ...circles, ...sector], circles), total: list.length + circles.length + sector.length }
}

/** A period's weeks (goal-plan-tab D2): each week from `weekStartOf`, cut at the period's edges. */
export function periodWeeks(range: PlanRange, weekStartOf: (iso: string) => string): PlanRange[] {
  const out: PlanRange[] = []
  for (let from = range.from; from <= range.to;) {
    const end = addDaysISO(weekStartOf(from), 6)
    const to = end < range.to ? end : range.to
    out.push({ from, to })
    from = addDaysISO(to, 1)
  }
  return out
}

/** Every day of a period, in order. */
export function periodDays(range: PlanRange): string[] {
  const out: string[] = []
  for (let d = range.from; d <= range.to; d = addDaysISO(d, 1)) out.push(d)
  return out
}
