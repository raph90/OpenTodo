import { evaluateGoal, type GoalEvalContext, type GoalPeriod } from './goals'
import type { Goal } from './types'

/** Rebuild the cumulative score from dated evidence. Current links and weights
 * apply throughout. Project and label membership has no reliable history. */
export function goalDetail(goal: Goal, ctx: GoalEvalContext, period: GoalPeriod, today: string) {
  const changes = new Map<string, Map<string, number>>()
  const record = (id: string, date: string, score: number) => {
    const day = changes.get(date) ?? new Map<string, number>()
    day.set(id, score)
    changes.set(date, day)
  }
  const ongoing = !goal.metric_kind && !goal.target_date
  const ev = evaluateGoal(goal, ongoing ? { ...ctx, record } : ctx, period, today)
  if (!ongoing || !ev.items.length) return ev
  for (const item of ev.items) {
    if (item.kind === 'habit') continue
    if (item.kind !== 'subgoal') return ev
    const child = ctx.goals.find((g) => g.id === item.id)
    if (child?.metric_kind === 'daily_rating' && !child.target_date) continue
    if (!child || child.target_date || !['average', 'total'].includes(child.metric_kind)
      || ctx.links.some((l) => !l.deleted_at && l.target_kind !== 'habit_points' && l.goal_id === child.id)
      || ctx.goals.some((g) => !g.deleted_at && g.parent_id === child.id && g.counts_towards_parent)) return ev
  }
  const total = ev.items.reduce((sum, item) => sum + item.weight, 0)
  const scores = new Map<string, number>()
  const history = []
  for (const date of [...changes.keys()].sort()) {
    for (const [id, score] of changes.get(date)!) scores.set(id, score)
    if (date < ev.windowStart || date >= today) continue
    const sum = ev.items.reduce((n, item) => n + (scores.get(item.id) ?? 0) * item.weight, 0)
    history.push({ date, value: 100 * sum / total })
  }
  // Pin the latest value to the same evaluation used by the progress card.
  if (ev.windowStart <= today) history.push({ date: today, value: ev.progress * 100 })
  return { ...ev, history }
}
