// Goal plans (fork change goal-plans, design D1, D5): a goal's plan is the tasks
// carrying its id in `plan_goal_id`, each on its due date. This module is pure: it
// says whether each planned item was kept, missed or is still pending, lays the
// plan out in weeks, and scores how closely it was kept. It never changes the
// goal's own progress.
import { addDaysISO } from './dates'
import { isOccurrenceRecord } from './recurring'
import type { Task } from './types'

export type PlanStatus = 'kept' | 'missed' | 'pending' | 'excluded'

export interface PlanContext {
  today: string
  /** The logical day of an instant, in the user's zone. */
  dayOf: (ms: number) => string
  /** The away period, when one is set: a skipped check-in inside it counts as neither kept nor missed. */
  away?: { from: string; to: string } | null
  /** Ids of habits: a habit's check-in counts for its own day, whenever it was ticked. */
  habits?: ReadonlySet<string>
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

/** Kept ÷ (kept + missed) as a whole percentage, or null while nothing is counted. */
export function planScore(statuses: readonly PlanStatus[]): number | null {
  let kept = 0, missed = 0
  for (const s of statuses) {
    if (s === 'kept') kept++
    else if (s === 'missed') missed++
  }
  return kept + missed ? Math.round((kept / (kept + missed)) * 100) : null
}

export interface PlanItem {
  task: Task
  day: string | null
  status: PlanStatus
}

export interface PlanWeek {
  /** Numbered from the plan's first week, from 1. */
  n: number
  start: string
  end: string
  days: { date: string; items: PlanItem[] }[]
  kept: number
  counted: number
  score: number | null
}

export interface GoalPlanView {
  weeks: PlanWeek[]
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
export function planGoals(task: Planned): string[] {
  if (!task.plan_goal_id) return []
  return [...new Set([task.plan_goal_id, ...(task.plan_goal_ids ?? [])])]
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
export function planTasks(goalId: string, tasks: Iterable<Task>): Task[] {
  const out: Task[] = []
  for (const t of tasks) if (!t.deleted_at && onPlanOf(t, goalId)) out.push(t)
  return out
}

function tally(items: readonly PlanItem[]) {
  const statuses = items.map((i) => i.status)
  const kept = statuses.filter((s) => s === 'kept').length
  const counted = kept + statuses.filter((s) => s === 'missed').length
  return { kept, counted, score: planScore(statuses) }
}

/**
 * A goal's plan laid out by week (design D1): from the week of its earliest item, or
 * this week when that is earlier (the end date's week when the goal has ended), to the
 * week holding the end date. `weekStartOf` gives the first day of a date's week.
 */
export function goalPlan(endDate: string, tasks: readonly Task[], ctx: PlanContext, weekStartOf: (iso: string) => string): GoalPlanView {
  const items = tasks.map((task): PlanItem => ({ task, day: planDay(task), status: planStatus(task, ctx) }))
  const last = weekStartOf(endDate)
  const now = weekStartOf(ctx.today)
  let first = now <= last ? now : last
  for (const i of items) if (i.day && i.day <= addDaysISO(last, 6) && weekStartOf(i.day) < first) first = weekStartOf(i.day)
  const byDay = new Map<string, PlanItem[]>()
  for (const i of items) {
    if (!i.day) continue
    const list = byDay.get(i.day)
    if (list) list.push(i)
    else byDay.set(i.day, [i])
  }
  const weeks: PlanWeek[] = []
  for (let start = first, n = 1; start <= last; start = addDaysISO(start, 7), n++) {
    const end = addDaysISO(start, 6)
    const days = Array.from({ length: 7 }, (_, d) => addDaysISO(start, d)).map((date) => ({ date, items: byDay.get(date) ?? [] }))
    weeks.push({ n, start, end, days, ...tally(days.flatMap((d) => d.items)) })
  }
  const lastDay = addDaysISO(last, 6)
  const after = items.filter((i) => i.day && i.day > lastDay)
  const noDay = items.filter((i) => !i.day)
  // Items before the plan's first week cannot exist (it starts at the earliest), so every dated item is counted once.
  return { weeks, after, noDay, ...tally(items.filter((i) => i.day)) }
}

/** A plan's months (goal-plan-months): each week under the month it starts in, with the month's kept, counted and score. */
export interface PlanMonth { month: string; weeks: PlanWeek[]; kept: number; counted: number; score: number | null }

export function planMonths(weeks: readonly PlanWeek[]): PlanMonth[] {
  const out: PlanMonth[] = []
  for (const w of weeks) {
    const month = w.start.slice(0, 7)
    let m = out.at(-1)
    if (m?.month !== month) out.push(m = { month, weeks: [], kept: 0, counted: 0, score: null })
    m.weeks.push(w)
    m.kept += w.kept
    m.counted += w.counted
    m.score = m.counted ? Math.round((m.kept / m.counted) * 100) : null
  }
  return out
}
