import { isListedActivity } from './activities'
import { nameId } from './ids'
import type { Effect, HabitTally, Task } from './types'

export const linkId = (source: string, target: string) => nameId('activity-activity', `${source}:${target}`)
export const logId = (row: HabitTally) => row.log_origin || row.id
export const privateActivity = (task: Task) => isListedActivity(task) && !task.project_id
export const positive = (n: number) => Number.isFinite(n) && n > 0
export const earlierTotal = (row: HabitTally) => !row.device.includes(':log:') && !/^(?:moved:[^:]+:)?(?:task|habit):/.test(row.device)
export const isPair = (e: Effect) => !e.deleted_at && e.source_kind === 'activity' && e.target_kind === 'activity'
export type LinkConfig = { per?: number; matches?: Record<string, string>; separate?: Record<string, string[]> }
export type LinkRow = { id: string; source: HabitTally; amount: number; targets: HabitTally[]; aggregate: boolean; choice: string }
type Linked = HabitTally & { linked?: HabitTally }
export const linkedSource = (row: Linked) => row.linked

function validMap(value: unknown, valid: (entry: unknown) => boolean) {
  return value === undefined || (value !== null && typeof value === 'object' && !Array.isArray(value) && Object.values(value).every(valid))
}

export function linkConfig(e: Effect): LinkConfig | null {
  try {
    const config = JSON.parse(e.activity_link || '') as LinkConfig
    if (!config || typeof config !== 'object' || Array.isArray(config) || !positive(e.amount)) return null
    if (!validMap(config.matches, (id) => typeof id === 'string') ||
        !validMap(config.separate, (ids) => Array.isArray(ids) && ids.every((id) => typeof id === 'string'))) return null
    return config.per === undefined || positive(config.per) ? config : null
  } catch {
    return null
  }
}

// Do not depend on arrival order. An edge in any cycle is inactive on every device.
export function closesCycle(source: string, target: string, links: readonly Effect[]) {
  const todo = [target]
  const seen = new Set<string>()
  while (todo.length) {
    const id = todo.pop()!
    if (id === source) return true
    if (seen.has(id)) continue
    seen.add(id)
    for (const e of links) if (e.source_id === id) todo.push(e.target_id)
  }
  return false
}

// A date is part of the immutable tally key. Concurrent replacements share an origin.
export function latestTallies(rows: readonly HabitTally[]) {
  const winners = new Map<string, HabitTally>()
  for (const row of rows) {
    if (linkedSource(row)) continue
    const key = `${row.series_id}:${logId(row)}`
    const before = winners.get(key)
    const diff = (row.log_revision ?? 0) - (before?.log_revision ?? 0)
    if (!before || diff > 0 || (!diff && row.id > before.id)) winners.set(key, row)
  }
  return [...winners.values()]
}

export function originalTallies(rows: readonly HabitTally[]) {
  return latestTallies(rows).filter((row) => !row.deleted_at)
}

export function reviewRows(source: HabitTally[], target: HabitTally[], amount: number, config: LinkConfig, through: number): LinkRow[] {
  const byDay = new Map<string, HabitTally[]>()
  for (const row of target) {
    if (!row.date || !positive(row.count) || row.created_at > through) continue
    const day = byDay.get(row.date) ?? []
    day.push(row)
    byDay.set(row.date, day)
  }
  return source.filter((row) => row.date && positive(row.count)).map((row) => {
    const id = logId(row)
    const aggregate = earlierTotal(row)
    const targets = row.created_at <= through ? byDay.get(row.date!) ?? [] : []
    const match = config.matches && Object.hasOwn(config.matches, id) ? config.matches[id] : undefined
    const seen = config.separate && Object.hasOwn(config.separate, id) ? config.separate[id] : undefined
    const reviewed = Array.isArray(seen) && targets.every((t) => seen.includes(logId(t)))
    let choice = reviewed || (!aggregate && !targets.length) ? 'add' : ''
    if (match) choice = match === 'skip' || targets.some((t) => logId(t) === match) ? match : ''
    return { id, source: row, amount: config.per ? row.count / config.per * amount : amount, targets, aggregate, choice }
  })
}

function projection(tasks: readonly Task[], effects: readonly Effect[], tallies: readonly HabitTally[]) {
  const originals = originalTallies(tallies)
  const rows: Linked[] = [...originals]
  const pending = new Set<string>()
  const live = new Set(tasks.filter(privateActivity).map((t) => t.id))
  const links = effects.filter((e) => isPair(e) && live.has(e.source_id) && live.has(e.target_id)
    && e.id === linkId(e.source_id, e.target_id) && linkConfig(e))
  const index = new Map<string, HabitTally[]>()
  for (const row of originals) {
    const list = index.get(row.series_id) ?? []
    list.push(row)
    index.set(row.series_id, list)
  }
  for (const e of new Map(links.map((e) => [e.id, e])).values()) {
    if (closesCycle(e.source_id, e.target_id, links)) {
      pending.add(e.id)
      continue
    }
    const contributions = reviewRows(index.get(e.source_id) ?? [], index.get(e.target_id) ?? [], e.amount, linkConfig(e)!, e.created_at)
    for (const { id, amount, source, choice } of contributions) {
      if (!choice || !positive(amount)) pending.add(e.id)
      if (choice !== 'add' || !positive(amount)) continue
      rows.push({ id: nameId(e.id, id), series_id: e.target_id, date: source.date, count: amount, device: `linked:${e.id}`,
        created_at: source.created_at, deleted_at: null, _clock: {}, linked: source })
    }
  }
  return { rows, pending }
}

export function effectiveTallies(tasks: readonly Task[], effects: readonly Effect[], tallies: readonly HabitTally[]): readonly HabitTally[] {
  if (!effects.some(isPair) && !tallies.some((r) => r.log_origin || linkedSource(r))) return tallies
  return projection(tasks, effects, tallies).rows
}

export function linkReview(tasks: readonly Task[], effects: readonly Effect[], tallies: readonly HabitTally[]) {
  return projection(tasks, effects, tallies).pending
}
