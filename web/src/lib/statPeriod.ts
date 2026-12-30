// A stat's breakdown over one calendar day, week or month (fork change
// stat-breakdown-periods): the same parts as the rolling breakdown (stats spec,
// "Period breakdown"), read from the levels and points already worked out.
import { addDaysISO } from './dateParts'
import { weekStartOf } from './dates'
import { breakdown, type Breakdown, type Contribution } from './statComposite'
import type { StatLevel } from './statLevel'
import type { StatView } from './statViews'
import type { Effect } from './types'

export type PeriodUnit = 'day' | 'week' | 'month'

export interface PeriodRange { start: string; end: string }

/** The calendar day, week (from the preferred first day) or month that holds `iso`. */
export function periodOf(unit: PeriodUnit, iso: string, weekStart: (iso: string) => string = weekStartOf): PeriodRange {
  if (unit === 'day') return { start: iso, end: iso }
  if (unit === 'week') {
    const start = weekStart(iso)
    return { start, end: addDaysISO(start, 6) }
  }
  const start = iso.slice(0, 8) + '01'
  const [y, m] = [Number(iso.slice(0, 4)), Number(iso.slice(5, 7))]
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
  return { start, end: addDaysISO(next, -1) }
}

/** The period before (−1) or after (+1) `range`. */
export function stepPeriod(unit: PeriodUnit, range: PeriodRange, dir: 1 | -1, weekStart?: (iso: string) => string): PeriodRange {
  return periodOf(unit, dir < 0 ? addDaysISO(range.start, -1) : addDaysISO(range.end, 1), weekStart)
}

/** The level on `date`: the last one on or before it, or null before the first. */
export function levelOn(levels: readonly StatLevel[], date: string, exact = false): number | null {
  let lo = 0, hi = levels.length - 1, found: number | null = null
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (levels[mid].date <= date) { found = levels[mid].level; lo = mid + 1 } else hi = mid - 1
  }
  return exact && levels[hi]?.date !== date ? null : found
}

function periodLevel(view: StatView, date: string) {
  return levelOn(view.levels, date, !!view.stat.activity_id || !!view.hasRollingMember)
}

/** A stat's level the day before `range`: its own, else its baseline, first reading or members' start. */
function startLevel(view: StatView, views: ReadonlyMap<string, StatView>, range: PeriodRange, end: string, path: ReadonlySet<string>, memo: Memo): number {
  const known = memo.starts.get(view.stat.id)
  if (known !== undefined) return known
  const level = startLevelOf(view, views, range, end, path, memo)
  memo.starts.set(view.stat.id, level)
  return level
}

function startLevelOf(view: StatView, views: ReadonlyMap<string, StatView>, range: PeriodRange, end: string, path: ReadonlySet<string>, memo: Memo): number {
  const { stat, levels } = view
  const own = periodLevel(view, addDaysISO(range.start, -1))
  if (own !== null) return own
  if (stat.kind === 'effort') return Math.min(100, Math.max(0, stat.baseline))
  const first = levels.find((l) => l.date >= range.start)?.level ?? levels.at(-1)?.level ?? 0
  if (stat.kind === 'measured' || path.has(stat.id)) return first
  const inner = new Set(path).add(stat.id)
  const members = (view.members ?? view.effects).flatMap((e) => {
    const v = views.get(e.source_id)
    // As in rangeBreakdown: only members with a level by the period's end count.
    return v && !inner.has(v.stat.id) && periodLevel(v, end) !== null && e.weight ? [{ v, weight: e.weight }] : []
  })
  const total = members.reduce((n, m) => n + m.weight, 0)
  return total ? members.reduce((n, m) => n + m.weight * Math.min(100, startLevel(m.v, views, range, end, inner, memo)), 0) / total : first
}

export interface PeriodBreakdown extends Breakdown { change: number }

/**
 * One calculation's results by stat: a member shared by several composites (or reached
 * by many paths through layers of them) is worked out once, then scaled per link.
 */
interface Memo { breakdowns: Map<string, PeriodBreakdown>; starts: Map<string, number> }

const EMPTY: PeriodBreakdown = { parts: [], drift: 0, other: 0, change: 0 }

/**
 * How far a stat's level moved over a period (stat-page-periods): its level at the end
 * (today, while the period runs) against where it stood before the period, as
 * rangeBreakdown reads it (an effort stat made in the period starts at its baseline);
 * null without a level by the end.
 */
export function periodChange(view: StatView, views: ReadonlyMap<string, StatView>, range: PeriodRange, today: string): number | null {
  const last = range.end < today ? range.end : today
  const end = periodLevel(view, last)
  if (end === null) return null
  return end - startLevel(view, views, range, last, new Set(), { breakdowns: new Map(), starts: new Map() })
}

/**
 * What moved a stat from the end of the day before `start` to the end of `end`
 * (today at the latest): each action's points by source, a member's scaled by its
 * share of a composite's weights, and the drift, adding up to the change.
 */
export function rangeBreakdown(view: StatView, views: ReadonlyMap<string, StatView>, byEffect: ReadonlyMap<string, Effect>, range: PeriodRange, today: string): PeriodBreakdown {
  return breakdownOf(view, views, byEffect, range, today, new Set(), { breakdowns: new Map(), starts: new Map() })
}

function breakdownOf(view: StatView, views: ReadonlyMap<string, StatView>, byEffect: ReadonlyMap<string, Effect>, range: PeriodRange, today: string, path: ReadonlySet<string>, memo: Memo): PeriodBreakdown {
  const known = memo.breakdowns.get(view.stat.id)
  if (known) return known
  const out = computeBreakdown(view, views, byEffect, range, today, path, memo)
  memo.breakdowns.set(view.stat.id, out)
  return out
}

function computeBreakdown(view: StatView, views: ReadonlyMap<string, StatView>, byEffect: ReadonlyMap<string, Effect>, range: PeriodRange, today: string, path: ReadonlySet<string>, memo: Memo): PeriodBreakdown {
  const end = range.end < today ? range.end : today
  if (end < range.start) return EMPTY
  const { stat, levels } = view
  const last = periodLevel(view, end)
  if (last === null) return EMPTY
  const before = addDaysISO(range.start, -1)

  if (stat.kind === 'effort') {
    const base = Math.min(100, Math.max(0, stat.baseline))
    const change = last - (levelOn(levels, before) ?? base)
    const actions: Contribution[] = []
    let points = 0
    for (const [date, list] of view.parts) {
      if (date < range.start || date > end) continue
      for (const p of list) {
        const e = byEffect.get(p.effectId)
        if (!e) continue
        // A done rule's half points on a tiny day say tiny, not done.
        const trigger = p.trigger ?? e.trigger
        actions.push({ source: e.source_id, kind: e.source_kind, stat: stat.id, points: p.points, count: p.count, ...(trigger ? { trigger } : {}) })
        points += p.points
      }
    }
    // A level set by hand is its own row (fork change stat-set), not fading.
    const set = levels.reduce((sum, l) => (l.set !== undefined && l.date >= range.start && l.date <= end ? sum + l.set : sum), 0)
    if (set) actions.push({ source: stat.id, kind: 'set', stat: stat.id, points: set, count: levels.filter((l) => l.set !== undefined && l.date >= range.start && l.date <= end).length })
    return { ...breakdown(change, actions, change - points - set), change }
  }

  if (stat.kind === 'measured') {
    const change = last - startLevel(view, views, range, end, path, memo)
    const parts = change ? [{ kind: stat.activity_id ? 'activity' : 'measure', source: stat.activity_id ?? stat.measure_id ?? '', stat: stat.id, count: 1, points: change }] : []
    return { ...breakdown(change, parts, 0), change }
  }

  // Composite: each member's own breakdown, scaled as the rolling one is (statViews).
  // A synced cycle skips the member already on this path; shared subtrees still count.
  // Only members with a level by the period's end carry weight, as in compositeLevels.
  const inner = new Set(path).add(stat.id)
  // The links the levels used (statViews drops a cycle's edge back), else every link.
  const members = (view.members ?? view.effects).flatMap((e) => {
    const v = views.get(e.source_id)
    const current = v && !inner.has(v.stat.id) ? periodLevel(v, end) : null
    return v && current !== null && e.weight ? [{ v, weight: e.weight, current }] : []
  })
  const total = members.reduce((n, m) => n + m.weight, 0)
  // Without a level before the period, start where the members start, so their parts add up.
  const prior = periodLevel(view, before) ?? (total ? members.reduce((n, m) => n + m.weight * Math.min(100, startLevel(m.v, views, range, end, inner, memo)), 0) / total : last)
  const change = last - prior
  const parts: Contribution[] = []
  let drift = 0
  for (const { v, weight, current } of members) {
    const own = breakdownOf(v, views, byEffect, range, today, inner, memo)
    const scale = weight / total * (own.change ? (Math.min(100, current) - Math.min(100, current - own.change)) / own.change : 1)
    for (const p of own.parts) parts.push({ ...p, points: scale * p.points })
    drift += scale * own.drift
  }
  return { ...breakdown(change, parts, drift), change }
}
