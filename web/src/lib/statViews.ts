// One calculation per live stat. Keep all dates until the period and member weights are known.
import { addDaysISO } from './dateParts'
import { dayTotals, isOpenActivity } from './activities'
import { effectiveTallies } from './linkedActivities'
import { habitDays, isAvoidHabit, isOpenHabit } from './habits'
import { habitNumberSeries, parseHabitRef } from './habitNumbers'
import { breakdown, compositeLevels, membersOf, type Breakdown } from './statComposite'
import { rangeBreakdown } from './statPeriod'
import { bandOf, dailyPoints, holdDays, holdEffects, measureDayValues, measuredLevels, measuredSummary, readOf, rollingLevels, statEffects, statLevels, statPoints, statSummary, type StatData, type StatLevel, type StatPart, type StatSummary, type MeasuredRead, type MeasuredSummary } from './statLevel'
import type { Effect, Stat } from './types'

export interface StatView {
  stat: Stat
  levels: StatLevel[]
  parts: Map<string, StatPart[]>
  summary: Omit<StatSummary, 'level' | 'band'> & Pick<MeasuredSummary, 'level' | 'band'>
  effects: Effect[]
  measured?: MeasuredSummary & { read: MeasuredRead | 'activity'; includedDays?: number }
  breakdown?: Breakdown
  /** A composite's member links that count in its levels: a synced cycle drops the edge back. */
  members?: Effect[]
  hasRollingMember?: boolean
  activityWindow?: { amounts: ReadonlyMap<string, number>; confirmed?: ReadonlySet<string>; unit: string }
}

export function byStatScore(a: StatView, b: StatView): number {
  const left = a.summary.level, right = b.summary.level
  if (left === null || right === null) return Number(left === null) - Number(right === null)
  return right - left
}

function measuredView(stat: Stat, effects: readonly Effect[], data: StatData, today: string, weeks: number): StatView {
  if (stat.activity_id) {
    const activity = data.tasks.find((t) => t.id === stat.activity_id && isOpenActivity(t))
    const habit = data.tasks.find((t) => t.id === stat.confirmation_habit_id && isOpenHabit(t) && !isAvoidHabit(t))
    const start = stat.created_at ? data.dayOf(stat.created_at) : today
    const history = addDaysISO(today, -84)
    const first = start < history ? start : history
    const from = addDaysISO(first, 1 - Math.min(3640, stat.window_days ?? 14))
    const confirmed = habit && new Set(habitDays(habit, data.tasks, from, today, today, { ...data.habitOpts, tallies: data.tallies })
      .filter((d) => d.state === 'done').map((d) => d.date))
    const activityWindow = activity && !stat.measure_id && (!stat.confirmation_habit_id || habit)
      ? { amounts: dayTotals(activity.id, data.tallies), confirmed, unit: activity.habit_unit ?? '' } : undefined
    const { days: rolling, count } = activityWindow
      ? rollingLevels(stat, activityWindow.amounts, confirmed, from, today)
      : { days: [], count: 0 }
    const days = rolling.filter((day) => day.date >= first)
    const s = measuredSummary(stat, count ? days : [], weeks, today)
    return { stat, levels: days, activityWindow, parts: new Map(), effects: [], summary: { ...s, moved: [] }, measured: { ...s, read: 'activity', includedDays: count },
      breakdown: breakdown(s.change, count ? [{ kind: 'activity', source: stat.activity_id, stat: stat.id, count, points: s.change }] : [], 0) }
  }
  const id = stat.measure_id ?? ''
  const ref = parseHabitRef(id)
  const m = data.measures.find((x) => x.id === id && !x.deleted_at)
  const read = readOf(stat, m?.kind ?? null)
  const rows = ref ? habitNumberSeries(ref, data.tasks, today, data.habitOpts) : m ? data.readings.get(id) ?? [] : []
  const values = measureDayValues(m?.kind ?? 'read', rows)
  const from = values.keys().next().value
  const holds = read === 'estimate' && from ? holdDays(stat.id, effects, data, from, today) : new Map()
  const levels = measuredLevels(stat, read, values, holds, today)
  const s = measuredSummary(stat, levels, weeks, today)
  return {
    stat, levels, parts: new Map(), summary: { ...s, moved: [] }, measured: { ...s, read },
    effects: read === 'estimate' ? holdEffects(stat.id, effects, data) : [],
    breakdown: breakdown(s.change, s.level === null ? [] : [{ kind: 'measure', source: id, stat: stat.id, count: 1, points: s.change }], 0),
  }
}

function compositeView(stat: Stat, links: Effect[], visit: (id: string) => StatView | undefined, byEffect: ReadonlyMap<string, Effect>, today: string, weeks: number): StatView {
  const members = links.flatMap((e) => {
    const v = visit(e.source_id)
    return v && v.levels.length ? [{ weight: e.weight!, levels: v.levels, view: v, link: e }] : []
  })
  const levels = compositeLevels(members)
  const level = levels.at(-1)?.date === today ? levels.at(-1)!.level : null
  const before = addDaysISO(today, -7 * weeks)
  // The change runs from the reading before the window, or the composite's first one.
  const start = levels.find((l) => l.date >= before)
  const change = level === null ? 0 : level - (start?.level ?? 0)
  const spark = levels.filter((l) => l.date > before).map((l) => l.level)
  const view: StatView = { stat, levels, parts: new Map(), effects: links, members: members.map((m) => m.link),
    hasRollingMember: members.some(({ view }) => view.stat.activity_id || view.hasRollingMember),
    summary: { level, change, band: level === null ? null : bandOf(level, stat), spark, drift: 0, moved: [] } }
  // What moved it after that starting reading, member by member, as a stat's page reads a period:
  // points already in the starting reading are left out, later ones kept (stat-no-other).
  const views = { get: (id: string) => (id === stat.id ? view : visit(id)) } as ReadonlyMap<string, StatView>
  const range = { start: start ? addDaysISO(start.date, 1) : today, end: today }
  const after = rangeBreakdown(view, views, byEffect, range, today)
  const b = breakdown(change, after.parts, after.drift)
  // What the members' own changes do not explain: a member starting (or ending) its readings in the window.
  const joined = change - after.parts.reduce((n, p) => n + p.points, 0) - after.drift
  if (Math.abs(joined) >= 0.005) b.joined = joined
  view.breakdown = b
  view.summary.drift = after.drift
  return view
}

export function statViews(stats: readonly Stat[], effects: readonly Effect[], data: StatData, today: string, weeks: number): StatView[] {
  data = { ...data, tallies: effectiveTallies(data.tasks, effects, data.tallies) }
  const byId = new Map(stats.filter((s) => !s.deleted_at).map((s) => [s.id, s]))
  const cache = new Map<string, StatView | undefined>()
  const byEffect = new Map(effects.map((e) => [e.id, e]))
  function visit(id: string): StatView | undefined {
    const stat = byId.get(id)
    if (!stat || cache.has(id)) return cache.get(id)
    cache.set(id, undefined) // A cycle synced from another device has no level on this edge.
    let view: StatView
    if (stat.kind === 'measured') view = measuredView(stat, effects, data, today, weeks)
    else if (stat.kind === 'composite') view = compositeView(stat, membersOf(id, effects).filter((e) => byId.has(e.source_id)), visit, byEffect, today, weeks)
    else {
      const made = stat.created_at ? data.dayOf(stat.created_at) : today
      // A level set by hand for a day before the stat was made starts its levels there (fork change stat-set-one-offs).
      const earliest = [...(data.sets?.get(id)?.keys() ?? [])].sort()[0]
      const from = earliest && earliest < made ? earliest : made
      const parts = statPoints(id, effects, data, from, today)
      const levels = statLevels(stat, from, today, dailyPoints(parts), data.sets?.get(id))
      const summary = statSummary(stat, levels, parts, weeks, today)
      const actions = summary.moved.flatMap((d) => d.parts.map((p) => {
        const e = byEffect.get(p.effectId)!
        return { source: e.source_id, kind: e.source_kind, stat: id, points: p.points, count: p.count }
      }))
      if (summary.set) {
        const start = addDaysISO(today, -7 * weeks + 1)
        actions.push({ source: id, kind: 'set', stat: id, points: summary.set, count: levels.filter((l) => l.set !== undefined && l.date >= start).length })
      }
      view = { stat, levels, parts, summary, effects: statEffects(id, effects, data), breakdown: breakdown(summary.change, actions, summary.drift) }
    }
    cache.set(id, view)
    return view
  }
  return [...byId.values()].sort((a, b) => Number(b.kind === 'composite') - Number(a.kind === 'composite') || a.position - b.position || (a.id < b.id ? -1 : 1)).map((s) => visit(s.id)!)
}
