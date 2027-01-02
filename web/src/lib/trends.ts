// Change over time for habits and goals (fork: habit-goal-trends): this week so far against the
// same days of last week, and this month so far against the same days of last month. A habit is
// measured by its kept rate (days kept over days due; a failed day is due and not kept, skipped and
// rest days count for neither (habit-failed D3)),
// a goal by its progress, read as of each day from the evidence dated up to it. Pure.
import { addDaysISO, daysBetweenISO, logicalDay, weekStartOf } from './dates'
import { evaluateGoal, type GoalEvalContext } from './goals'
import { habitDays, type HabitOptions } from './habits'
import { addMonthsISO } from './month'
import type { Goal, Task } from './types'

/** A rate or a progress as a fraction (0–1), now and then; `delta` is now − then, null when either is unknown. */
export interface Trend {
  now: number | null
  prev: number | null
  delta: number | null
}

export interface Trends {
  week: Trend
  month: Trend
}

const trend = (now: number | null, prev: number | null): Trend => ({ now, prev, delta: now === null || prev === null ? null : now - prev })

/** This week so far and the same days of last week; this month so far and the same days of last month. */
export function trendWindows(today: string, weekStart: (iso: string) => string = weekStartOf) {
  const week = weekStart(today)
  const month = `${today.slice(0, 8)}01`
  const lastMonth = addMonthsISO(month, -1)
  return {
    week: { from: week, to: today, prevFrom: addDaysISO(week, -7), prevTo: addDaysISO(today, -7) },
    month: { from: month, to: today, prevFrom: lastMonth, prevTo: addMonthsISO(today, -1) },
  }
}

/** Days kept over days due in [from, to]; today counts only once kept. Null with no day due. */
function habitCounts(series: Task, rows: readonly Task[], from: string, to: string, today: string, opts?: HabitOptions) {
  let kept = 0
  let due = 0
  for (const day of habitDays(series, rows, from, to, today, opts)) {
    if (day.state === 'done' || day.state === 'tiny') { kept++; due++ }
    // A failed day counts against the habit at once, today included (habit-failed D3).
    else if (day.state === 'failed' || day.state === 'slipped') due++
    // Today counts only once kept: an amount part-logged today is not yet due.
    else if ((day.state === 'partial' || day.state === 'missed') && day.date !== today) due++
  }
  return { kept, due }
}

export function weeklyHabitRate(series: Task, rows: readonly Task[], today: string, opts?: HabitOptions) {
  const age = Math.max(1, daysBetweenISO(logicalDay(series.created_at), today) + 1)
  const days = Math.min(28, age)
  const count = (start: number, end: number) => habitCounts(series, rows, addDaysISO(today,start), addDaysISO(today,end), today, opts).kept
  return { now: count(1-days,0)*7/days, prev: age >= 56 ? count(-55,-28)/4 : null }
}

export function keptRate(series: Task, rows: readonly Task[], from: string, to: string, today: string, opts?: HabitOptions): number | null {
  const { kept, due } = habitCounts(series,rows,from,to,today,opts)
  return due > 0 ? kept / due : null
}

export function habitTrends(series: Task, rows: readonly Task[], today: string, opts?: HabitOptions, weekStart?: (iso: string) => string): Trends {
  const w = trendWindows(today, weekStart)
  const rate = (from: string, to: string) => keptRate(series, rows, from, to, today, opts)
  return {
    week: trend(rate(w.week.from, w.week.to), rate(w.week.prevFrom, w.week.prevTo)),
    month: trend(rate(w.month.from, w.month.to), rate(w.month.prevFrom, w.month.prevTo)),
  }
}

/** The end of `date` on this device, in Unix ms. */
const endOf = (date: string): number => new Date(`${date}T23:59:59.999`).getTime()

/**
 * The evidence as it stood at the end of `date`: tasks, subgoals and links made later left out,
 * tasks and goals completed later open again, metric entries dated later left out.
 */
export function contextAsOf(ctx: GoalEvalContext, date: string): GoalEvalContext {
  const end = endOf(date)
  const asOf = (list: readonly Task[]) => list.flatMap((x) => (x.created_at > end ? [] : x.completed_at && x.completed_at > end ? [{ ...x, completed_at: null }] : [x]))
  const goals = ctx.goals.flatMap((g) => (g.created_at > end ? [] : g.done_at && g.done_at > end ? [{ ...g, done_at: 0 }] : [g]))
  const directTasks = ctx.directTasks && new Map(asOf([...ctx.directTasks.values()]).map((x) => [x.id, x]))
  return { ...ctx, goals, directTasks, links: ctx.links.filter((l) => l.created_at <= end), tasks: asOf(ctx.tasks), ...(ctx.allTasks ? { allTasks: asOf(ctx.allTasks) } : {}), entries: ctx.entries.filter((e) => !e.date || e.date <= date) }
}

/** A goal's progress now against a week and a month ago, each read from the evidence up to that day. */
export function goalTrends(goal: Goal, ctx: GoalEvalContext, today: string): Trends {
  const at = (date: string) => {
    if (date === today) return evaluateGoal(goal, ctx, 'whole', date).progress
    const then = contextAsOf(ctx, date)
    // The goal as it stood then: not yet made is nothing to compare, done later is open again.
    if (goal.created_at > endOf(date)) return null
    return evaluateGoal(goal.done_at && goal.done_at > endOf(date) ? { ...goal, done_at: 0 } : goal, then, 'whole', date).progress
  }
  const now = at(today)
  const weekAgo = addDaysISO(today, -7)
  const monthAgo = addMonthsISO(today, -1)
  // Before the goal began there is nothing to compare with.
  const began = (date: string) => !goal.start_date || goal.start_date <= date
  return {
    week: trend(now, began(weekAgo) ? at(weekAgo) : null),
    month: trend(now, began(monthAgo) ? at(monthAgo) : null),
  }
}
