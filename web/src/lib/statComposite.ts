import type { Effect } from './types'
import type { StatLevel } from './statLevel'

export function membersOf(id: string, effects: readonly Effect[]): Effect[] {
  return effects.filter((e) => !e.deleted_at && e.source_kind === 'stat' && e.target_kind === 'stat' && e.target_id === id && (e.weight ?? 0) > 0)
    .sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : 1))
}

export function wouldLoop(target: string, member: string, effects: readonly Effect[]): boolean {
  const seen = new Set<string>()
  const pending = [member]
  while (pending.length) {
    const id = pending.pop()!
    if (id === target) return true
    if (seen.has(id)) continue
    seen.add(id)
    for (const e of membersOf(id, effects)) pending.push(e.source_id)
  }
  return false
}

// Only days with a level supply weight. A member can exceed its own target but contributes at most 100.
export function compositeLevels(members: readonly { weight: number; levels: readonly StatLevel[] }[]): StatLevel[] {
  const totals = new Map<string, { sum: number; weight: number }>()
  for (const m of members) {
    if (!(m.weight > 0)) continue
    for (const { date, level } of m.levels) {
      const t = totals.get(date) ?? { sum: 0, weight: 0 }
      t.sum += m.weight * Math.min(100, level)
      t.weight += m.weight
      totals.set(date, t)
    }
  }
  return [...totals.keys()].sort().map((date) => {
    const t = totals.get(date)!
    return { date, level: t.sum / t.weight }
  })
}

/** `trigger`: what fired a habit's, label's or project's points (done, tiny, missed, overdue), so each reads apart. */
export interface Contribution { source: string; kind: string; stat: string; count: number; points: number; trigger?: string }
export interface Breakdown {
  parts: Contribution[]; drift: number; other: number; change: number
  /** A composite's change from members gaining or losing a reading in the period, not from any action or fading (stat-no-other). */
  joined?: number
}

// Keep fractions through nested composites. Round only for display.
export function breakdown(change: number, parts: Contribution[], drift: number): Breakdown {
  const merged = new Map<string, Contribution>()
  for (const part of parts) {
    const key = JSON.stringify([part.kind, part.source, part.stat, part.trigger ?? ''])
    const old = merged.get(key)
    if (old) { old.points += part.points; old.count += part.count }
    else merged.set(key, { ...part })
  }
  const list = [...merged.values()]
  const other = Math.round(change) - Math.round(drift) - list.reduce((sum, p) => sum + Math.round(p.points), 0)
  return { parts: list, drift, other, change }
}
