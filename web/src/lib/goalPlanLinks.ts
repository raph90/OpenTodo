// Linked items on a goal's plan (goal-plan-linked-items, design D1-D5): what a goal's links
// to habits, projects and labels ask for between the goal's start and its end date, worked
// out when the plan is drawn and never stored. Pure: the plan merges these with the items
// planned by hand (goalPlan.ts), and dragging writes what planning writes today.
import { addDaysISO } from './dates'
import { habitRule, habitTarget, isAvoidHabit, periodEnd, periodStart, scheduled, type TargetPeriod } from './habits'
import { bounded, lineageOf, pieceEnd, type Piece } from './lineage'
import type { Rule } from './recurrence'
import { occurrenceId } from './ids'
import { planDay, planStatus, type PlanContext, type PlanItem, type PlanStatus } from './goalPlan'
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
  /** The pieces of the habit's lineage, each from its first day (the root's is null). */
  lineage: readonly { id: string; start: string | null }[]
}

/** The piece of a circle's habit that owns a day: a split or resumed habit's later piece from its date. */
export function pieceOn(c: PlanCircle, day: string): string {
  let id = c.series.id
  for (const p of c.lineage) if (!p.start || p.start <= day) id = p.id
  return id
}

/** A task from a time sector, under its week or month (D5); `quarter` marks a quarter's. */
export interface SectorItem { task: Task; key: string; quarter: number | null; status: PlanStatus }

export interface LinkedPlan {
  /** Habit days and task rows, by day; start rows carry `start`. */
  items: PlanItem[]
  circles: PlanCircle[]
  /** Keyed by the week's first day (ISO week) or the month "YYYY-MM". */
  sector: SectorItem[]
  /** Every piece of each linked habit drawn by day, with the goal's window: a check-in of one planned elsewhere on a day inside it belongs here too. */
  habits: { id: string; from: string; to: string }[]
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
  const circles: PlanCircle[] = []
  const byDay: LinkedPlan['habits'] = []
  const roots = new Set<string>()
  for (const h of habits) {
    // The habit's whole lineage: a resumed or "This and following" piece continues it, drawn once
    // however many of its pieces the goal and its sub-goals link (PR 202 review).
    const pieces = lineageOf(h, tasks)
    if (roots.has(pieces[0].task.id)) continue
    roots.add(pieces[0].task.id)
    const lineage = pieces.map((p) => ({ id: p.task.id, start: p.start }))
    const spans = lineageSpans(pieces, w, ctx)
    const records = lineageRecords(pieces.map((p) => p.task), tasks)
    const days: PlanItem[] = []
    const seen = new Set<string>()
    for (const x of spans) {
      const target = habitTarget(x.piece)
      if (target) {
        circles.push(...habitCircles(x, target.target, target.period, records, input, ctx, seen, lineage))
        days.push(...placedDays(x, records, ctx))
      } else days.push(...habitDays(x, records, ctx))
    }
    for (const x of spans) if (!habitTarget(x.piece)) {
      byDay.push(...pieces.map((p) => ({ id: p.task.id, from: w.from, to: w.to })))
      break
    }
    items.push(...days)
  }
  return { items, circles, sector, habits: byDay }
}

/** The first and last day a habit can have a check-in in the window: from its creation, to its end. */
/** A piece of a habit's lineage and the days of the window it holds. */
interface PieceSpan { piece: Task; span: PlanWindow; rule: Rule | null }

/**
 * Each piece of a linked habit's lineage with the days it holds in the window: from its own
 * start (the root from the day it was made), to the day before the next piece, its end, or
 * the last day of its schedule (a graduated habit), so a graduation gap stays empty.
 */
function lineageSpans(pieces: readonly Piece[], w: PlanWindow, ctx: PlanContext): PieceSpan[] {
  const made = ctx.dayOf(pieces[0].task.created_at)
  return pieces.flatMap((p, i) => {
    const t = p.task
    if (t.deleted_at) return []
    const base = habitRule(t)
    const rule = base ? bounded(base, pieceEnd(pieces, i)) : null
    const start = p.start ?? made
    const from = start > w.from ? start : w.from
    let to = w.to
    const ended = t.completed_at ? ctx.dayOf(t.completed_at) : null
    for (const x of [ended, rule?.until ?? null]) if (x && x < to) to = x
    return from <= to ? [{ piece: t, span: { from, to }, rule }] : []
  })
}

/** A lineage's records by date, and the ids of those with no stored row (a last day completed on its series). */
interface Records { byDate: Map<string, Task>; synthetic: Set<string> }

function lineageRecords(pieces: readonly Task[], tasks: readonly Task[]): Records {
  // Every piece's records, also those of a piece the window misses: they fill a period it shares (PR 203 review).
  const ids = new Set(pieces.map((p) => p.id))
  const out = new Map<string, Task>()
  const synthetic = new Set<string>()
  for (const t of tasks) if (!t.deleted_at && t.series_id && ids.has(t.series_id) && isOccurrenceRecord(t)) out.set(recordDate(t)!, t)
  for (const p of pieces) {
    const last = p.completed_at && !p.deleted_at ? p.due?.date : null
    if (last && !out.has(last)) {
      const done = { ...standIn(p, last), completed_at: p.completed_at } as Task
      out.set(last, done)
      synthetic.add(done.id)
    }
  }
  return { byDate: out, synthetic }
}

/**
 * A target habit's check-ins on their days (goal-plans: "the habit SHALL show on that day"): one
 * open and placed there by any goal's plan or the Calendar, or one done there that a plan placed.
 * Its circle counts it, so the row does not.
 */
function placedDays(x: PieceSpan, records: Records, ctx: PlanContext): PlanItem[] {
  const out: PlanItem[] = []
  for (const [d, r] of records.byDate) {
    if (d < x.span.from || d > x.span.to || records.synthetic.has(r.id) || r.series_id !== x.piece.id) continue
    if (r.completed_at && !r.plan_goal_id) continue
    const day = r.due?.date ?? d
    out.push({ task: r, day, status: planStatus(r, ctx), linked: true, uncounted: true })
  }
  return out.sort((a, b) => (a.day! < b.day! ? -1 : a.day! > b.day! ? 1 : 0))
}

/** A habit on fixed days: its check-in on each scheduled day of its piece (D4), its record when it has one. */
function habitDays(x: PieceSpan, records: Records, ctx: PlanContext): PlanItem[] {
  const { piece: h, span, rule } = x
  if (!rule || rule.afterCompletion) return []
  const out: PlanItem[] = []
  for (let d = span.from; d <= span.to; d = addDaysISO(d, 1)) {
    const record = records.byDate.get(d)
    if (!record && !scheduled(rule, h.due?.date ?? null, d)) continue
    const task = record ?? standIn(h, d)
    // No stored record: a day not written yet, or a last day completed on its series.
    const standing = !record || records.synthetic.has(record.id)
    out.push({ task, day: d, status: record ? planStatus({ ...record, due: { ...record.due, date: d } } as Task, ctx) : standInStatus(h, d, ctx), linked: true, ...(standing ? { standIn: true } : {}) })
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
 * day order, a check-in already on a day (planned on any goal's plan or the Calendar) is placed
 * on it, and the rest are empty: missed once the period has ended, pending until then.
 */
function habitCircles(x: PieceSpan, n: number, period: TargetPeriod, { byDate: records }: Records, input: LinkInput, ctx: PlanContext, seen: Set<string>, lineage: PlanCircle['lineage']): PlanCircle[] {
  const { piece: h, span } = x
  const out: PlanCircle[] = []
  const days = [...records.keys()].sort()
  for (let from = periodStart(span.from, period, input.weekStart); from <= span.to; from = addDaysISO(periodEnd(from, period, input.weekStart), 1)) {
    const to = periodEnd(from, period, input.weekStart)
    // A period two pieces share is drawn once, by the first of them.
    if (seen.has(`${period}:${from}`)) continue
    seen.add(`${period}:${from}`)
    const inPeriod = days.filter((d) => from <= d && d <= to).map((d) => records.get(d)!)
    const done = inPeriod.filter(kept)
    // Any open check-in already on a day is placed there, whichever goal's plan or Calendar put it.
    const placed = inPeriod.filter((r) => !r.completed_at)
    const ended = to < ctx.today
    for (let i = 0; i < n; i++) {
      const r = done[i] ?? placed[i - done.length]
      const filled = i < done.length
      out.push({ series: h, period, from, to, index: i, day: r ? recordDate(r) : null, filled, status: filled ? 'kept' : ended ? 'missed' : 'pending', lineage })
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
