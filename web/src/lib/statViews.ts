// One calculation per live stat. Keep all dates until the period and member weights are known.
import { addDaysISO } from './dateParts'
import { habitNumberSeries, parseHabitRef } from './habitNumbers'
import { breakdown, compositeLevels, membersOf, type Breakdown, type Contribution } from './statComposite'
import { bandOf, dailyPoints, holdDays, holdEffects, measureDayValues, measuredLevels, measuredSummary, readOf, statEffects, statLevels, statPoints, statSummary, type StatData, type StatLevel, type StatPart, type StatSummary, type MeasuredRead, type MeasuredSummary } from './statLevel'
import type { Effect, Stat } from './types'

export interface StatView {
  stat: Stat
  levels: StatLevel[]
  parts: Map<string, StatPart[]>
  summary: Omit<StatSummary, 'level' | 'band'> & Pick<MeasuredSummary, 'level' | 'band'>
  effects: Effect[]
  measured?: MeasuredSummary & { read: MeasuredRead }
  breakdown?: Breakdown
  /** A composite's member links that count in its levels: a synced cycle drops the edge back. */
  members?: Effect[]
}

export function byStatScore(a: StatView, b: StatView): number {
  const left = a.summary.level, right = b.summary.level
  if (left === null || right === null) return Number(left === null) - Number(right === null)
  return right - left
}

function measuredView(stat: Stat, effects: readonly Effect[], data: StatData, today: string, weeks: number): StatView {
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

function compositeView(stat: Stat, links: Effect[], visit: (id: string) => StatView | undefined, today: string, weeks: number): StatView {
  const members = links.flatMap((e) => {
    const v = visit(e.source_id)
    return v && v.summary.level !== null ? [{ weight: e.weight!, levels: v.levels, view: v, link: e }] : []
  })
  const levels = compositeLevels(members)
  const level = levels.at(-1)?.level ?? null
  const before = addDaysISO(today, -7 * weeks)
  const start = levels.find((l) => l.date === before) ?? levels[0]
  const prior = start?.level ?? 0
  const change = level === null ? 0 : level - prior
  const total = members.reduce((n, m) => n + m.weight, 0)
  const parts: Contribution[] = []
  let drift = 0
  for (const { view, weight } of members) {
    // Only a member with a reading the day before the period explains the change with its actions.
    // One that began later starts at a level that already holds what it earned so far (the first
    // day's reading closes that day): `joined` below counts it, so nothing is called fading (stat-no-other).
    if (start?.date !== before || !(view.levels[0]?.date <= before)) continue
    const current = view.summary.level!
    const delta = view.summary.change
    const scale = weight / total * (delta ? (Math.min(100, current) - Math.min(100, current - delta)) / delta : 1)
    for (const p of view.breakdown?.parts ?? []) parts.push({ ...p, points: scale * p.points })
    drift += scale * (view.breakdown?.drift ?? 0)
  }
  const spark = levels.filter((l) => l.date > before).map((l) => l.level)
  // What the members' own changes do not explain: a member starting (or ending) its readings in the period.
  const joined = change - parts.reduce((n, p) => n + p.points, 0) - drift
  const b = breakdown(change, parts, drift)
  if (Math.abs(joined) >= 0.005) b.joined = joined
  return { stat, levels, parts: new Map(), effects: links, members: members.map((m) => m.link), breakdown: b,
    summary: { level, change, band: level === null ? null : bandOf(level, stat), spark, drift, moved: [] } }
}

export function statViews(stats: readonly Stat[], effects: readonly Effect[], data: StatData, today: string, weeks: number): StatView[] {
  const byId = new Map(stats.filter((s) => !s.deleted_at).map((s) => [s.id, s]))
  const cache = new Map<string, StatView | undefined>()
  const byEffect = new Map(effects.map((e) => [e.id, e]))
  function visit(id: string): StatView | undefined {
    const stat = byId.get(id)
    if (!stat || cache.has(id)) return cache.get(id)
    cache.set(id, undefined) // A cycle synced from another device has no level on this edge.
    let view: StatView
    if (stat.kind === 'measured') view = measuredView(stat, effects, data, today, weeks)
    else if (stat.kind === 'composite') view = compositeView(stat, membersOf(id, effects).filter((e) => byId.has(e.source_id)), visit, today, weeks)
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
