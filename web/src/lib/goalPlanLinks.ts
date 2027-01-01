// Linked items on a goal's plan (goal-plan-linked-items, design D1-D5): what a goal's links
// to habits, projects and labels ask for between the goal's start and its end date, worked
// out when the plan is drawn and never stored. Pure: the plan merges these with the items
// planned by hand (goalPlan.ts), and dragging writes what planning writes today.
import { addDaysISO } from './dates'
import { habitRule, habitTarget, isAvoidHabit, periodEnd, periodStart, scheduled, type TargetPeriod } from './habits'
import { occurrenceId } from './ids'
import { planDay, planGoals, planStatus, type PlanContext, type PlanItem, type PlanStatus } from './goalPlan'
import { projectSubtree } from './projectSubtree'
import { isOccurrenceRecord, recordDate } from './recurring'
import { parseSector, periodRange } from './sectors'
import type { Goal, GoalLink, Project, Task } from './types'

/** The days linked items show on: the goal's start (the week it was made, without one) to its end date. */
export interface PlanWindow { from: string; to: string }

export function planWindow(goal: Pick<Goal, 'start_date' | 'target_date' | 'created_at'>, dayOf: (ms: number) => string, weekStartOf: (iso: string) => string = (d) => d): PlanWindow | null {
  if (!goal.target_date) return null
  const from = goal.start_date || weekStartOf(dayOf(goal.created_at))
  return { from: from < goal.target_date ? from : goal.target_date, to: goal.target_date }
}

/** A habit done n times a week or a month: n circles on each period's heading (D4). */
export interface PlanCircle {
  series: Task
  period: TargetPeriod
  /** The period's first and last day. */
  from: string
  to: string
  /** The day of the check-in that fills it, or of the planned check-in placed on it. */
  day: string | null
  filled: boolean
  status: PlanStatus
  /** Its place among its period's circles, from 0. */
  index: number
}

/** A task from a time sector, under its week or month (D5); `quarter` marks a quarter's. */
export interface SectorItem { task: Task; key: string; quarter: number | null; status: PlanStatus }

export interface LinkedPlan {
  /** Habit days and task rows, by day; start rows carry `start`. */
  items: PlanItem[]
  circles: PlanCircle[]
  /** Keyed by the week's first day (ISO week) or the month "YYYY-MM". */
  sector: SectorItem[]
}

export interface LinkInput {
  goalId: string
  window: PlanWindow
  links: readonly GoalLink[]
  tasks: readonly Task[]
  projects: readonly Project[]
  weekStart: number
}

/** A goal and its sub-goals at every depth (D3): `parents` maps a goal to its parents. */
export function goalFamily(goalId: string, parents?: ReadonlyMap<string, readonly string[]>): Set<string> {
  const out = new Set([goalId])
  if (!parents) return out
  let grew = true
  while (grew) {
    grew = false
    for (const [child, ps] of parents) if (!out.has(child) && ps.some((p) => out.has(p))) { out.add(child); grew = true }
  }
  return out
}

/** A plain task a link can bring in: not a habit, a check-in or an activity. */
const plainTask = (t: Task) => !t.deleted_at && !t.habit && !t.series_id && !t.habit_activity

/** A start date, not "someday". */
const startDay = (t: Task): string | null => (t.start && /^\d{4}-\d{2}-\d{2}$/.test(t.start) ? t.start : null)

const inWindow = (w: PlanWindow, day: string | null) => !!day && w.from <= day && day <= w.to

/** A day a habit has no record for yet: a stand-in record, open, so the row draws and ticks as a check-in. */
function standIn(series: Task, date: string): Task {
  return {
    ...series, id: occurrenceId(series.id, date), series_id: series.id, occurrence_date: date, due: { date },
    recurrence: null, habit: false, completed_at: null, skipped: false, failed: false, tiny: false, slipped: false,
    plan_goal_id: null, plan_goal_ids: [],
  } as Task
}

/** What a goal's links ask for (D1): habits, tasks of projects (with sub-projects) and labels, within the window. */
export function linkedPlan(input: LinkInput, ctx: PlanContext): LinkedPlan {
  const { window: w, tasks } = input
  const family = goalFamily(input.goalId, ctx.parents)
  const links = input.links.filter((l) => !l.deleted_at && family.has(l.goal_id) && l.target_id)
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const projects = new Set<string>()
  const labels = new Set<string>()
  const habits: Task[] = []
  for (const l of links) {
    if (l.target_kind === 'project') for (const id of projectSubtree(l.target_id!, input.projects)) projects.add(id)
    else if (l.target_kind === 'label') labels.add(l.target_id!)
    else if (l.target_kind === 'habit') {
      const h = byId.get(l.target_id!)
      if (h && h.habit && !h.deleted_at && !habits.includes(h)) habits.push(h)
    }
  }
  const items: PlanItem[] = []
  const sector: SectorItem[] = []
  for (const t of tasks) {
    if (!plainTask(t)) continue
    if (!(t.project_id && projects.has(t.project_id)) && !t.labels?.some((l) => labels.has(l))) continue
    const due = planDay(t)
    const start = startDay(t)
    if (inWindow(w, due)) items.push({ task: t, day: due, status: planStatus(t, ctx), linked: true })
    if (inWindow(w, start) && start !== due) items.push({ task: t, day: start, status: 'pending', linked: true, start: true })
    if (!due && !start && t.sector) {
      const s = sectorOf(t, w, ctx.today)
      if (s) sector.push(s)
    }
  }
  const records = recordsOf(tasks, new Set(habits.map((h) => h.id)))
  // A finite habit's last occurrence can be completed on the series itself, with no record (PR 202 review).
  const terminal = new Set<string>()
  for (const h of habits) {
    const last = h.completed_at && h.due?.date
    if (!last || records.get(h.id)?.has(last)) continue
    const done = { ...standIn(h, last), completed_at: h.completed_at } as Task
    terminal.add(done.id)
    if (!records.has(h.id)) records.set(h.id, new Map())
    records.get(h.id)!.set(last, done)
  }
  const circles: PlanCircle[] = []
  for (const h of habits) {
    const target = habitTarget(h)
    if (target) {
      circles.push(...habitCircles(h, target.target, target.period, records.get(h.id) ?? new Map(), input, family, ctx))
    } else items.push(...habitDays(h, records.get(h.id) ?? new Map(), w, ctx, terminal))
  }
  return { items, circles, sector }
}

/** Each habit's records by date. */
function recordsOf(tasks: readonly Task[], habits: ReadonlySet<string>): Map<string, Map<string, Task>> {
  const out = new Map<string, Map<string, Task>>()
  for (const t of tasks) {
    if (t.deleted_at || !t.series_id || !habits.has(t.series_id) || !isOccurrenceRecord(t)) continue
    const date = recordDate(t)!
    let m = out.get(t.series_id)
    if (!m) out.set(t.series_id, (m = new Map()))
    m.set(date, t)
  }
  return out
}

/** The first and last day a habit can have a check-in in the window: from its creation, to its end. */
function habitSpan(h: Task, w: PlanWindow, ctx: PlanContext): PlanWindow | null {
  const created = ctx.dayOf(h.created_at)
  const from = created > w.from ? created : w.from
  // An ended habit stops at its end; a graduated one at its schedule's last day (PR 202 review).
  const ended = h.completed_at ? ctx.dayOf(h.completed_at) : null
  const until = habitRule(h)?.until ?? null
  let to = w.to
  if (ended && ended < to) to = ended
  if (until && until < to) to = until
  return from <= to ? { from, to } : null
}

/** A habit on fixed days: its check-in on each scheduled day (D4), its record when it has one. */
function habitDays(h: Task, records: ReadonlyMap<string, Task>, w: PlanWindow, ctx: PlanContext, terminal: ReadonlySet<string>): PlanItem[] {
  const rule = habitRule(h)
  const span = habitSpan(h, w, ctx)
  if (!rule || rule.afterCompletion || !span) return []
  const out: PlanItem[] = []
  for (let d = span.from; d <= span.to; d = addDaysISO(d, 1)) {
    const record = records.get(d)
    if (!record && !scheduled(rule, h.due?.date ?? null, d)) continue
    const task = record ?? standIn(h, d)
    out.push({ task, day: d, status: record ? planStatus({ ...record, due: { ...record.due, date: d } } as Task, ctx) : standInStatus(h, d, ctx), linked: true, ...(record && !terminal.has(record.id) ? {} : { standIn: true }) })
  }
  return out
}

function standInStatus(h: Task, day: string, ctx: PlanContext): PlanStatus {
  if (isAvoidHabit(h)) return day <= ctx.today ? 'kept' : 'pending'
  return day < ctx.today ? 'missed' : 'pending'
}

const kept = (r: Task) => !!r.completed_at && !r.skipped && !r.failed && !r.slipped

/**
 * A target habit's circles for each of its periods in the window (D4): check-ins fill them in
 * day order, a check-in planned on this goal's plan is placed on its day, and the rest are
 * empty: missed once the period has ended, pending until then.
 */
function habitCircles(h: Task, n: number, period: TargetPeriod, records: ReadonlyMap<string, Task>, input: LinkInput, family: ReadonlySet<string>, ctx: PlanContext): PlanCircle[] {
  const span = habitSpan(h, input.window, ctx)
  if (!span) return []
  const out: PlanCircle[] = []
  const days = [...records.keys()].sort()
  for (let from = periodStart(span.from, period, input.weekStart); from <= span.to; from = addDaysISO(periodEnd(from, period, input.weekStart), 1)) {
    const to = periodEnd(from, period, input.weekStart)
    const inPeriod = days.filter((d) => from <= d && d <= to).map((d) => records.get(d)!)
    const done = inPeriod.filter(kept)
    const placed = inPeriod.filter((r) => !r.completed_at && planGoals(r).some((g) => family.has(g)))
    const ended = to < ctx.today
    for (let i = 0; i < n; i++) {
      const r = done[i] ?? placed[i - done.length]
      const filled = i < done.length
      out.push({ series: h, period, from, to, index: i, day: r ? recordDate(r) : null, filled, status: filled ? 'kept' : ended ? 'missed' : 'pending' })
    }
  }
  return out
}

/** A sector task's place (D5): its week, or its month, or a quarter's first month inside the window. */
function sectorOf(t: Task, w: PlanWindow, today: string): SectorItem | null {
  const p = parseSector(t.sector)
  if (!p) return null
  const r = periodRange(p)
  if (r.end < w.from || r.start > w.to) return null
  const status: PlanStatus = t.completed_at ? 'kept' : r.end < today ? 'missed' : 'pending'
  if (p.kind === 'week') return { task: t, key: r.start, quarter: null, status }
  const first = r.start > w.from ? r.start : w.from
  return { task: t, key: first.slice(0, 7), quarter: p.kind === 'quarter' ? p.n : null, status }
}

/**
 * The Undated source of Add to plan (D8): the open tasks of a goal's linked projects (with
 * their sub-projects) and labels, and of its sub-goals', with no due date, start date or sector.
 */
export function undatedTasks(goalId: string, links: readonly GoalLink[], tasks: readonly Task[], projects: readonly Project[], parents?: ReadonlyMap<string, readonly string[]>): Task[] {
  const family = goalFamily(goalId, parents)
  const inProjects = new Set<string>()
  const labels = new Set<string>()
  for (const l of links) {
    if (l.deleted_at || !family.has(l.goal_id) || !l.target_id) continue
    if (l.target_kind === 'project') for (const id of projectSubtree(l.target_id, projects)) inProjects.add(id)
    else if (l.target_kind === 'label') labels.add(l.target_id)
  }
  return tasks.filter((t) => plainTask(t) && !t.completed_at && !t.due && !startDay(t) && !t.sector
    && ((!!t.project_id && inProjects.has(t.project_id)) || !!t.labels?.some((l) => labels.has(l))))
}
