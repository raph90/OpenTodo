// The habits whose today was checked in, skipped or set on this device, in the order they were (fork:
// habits-done-today). A habit settled while its list is open stays in place only when it was
// settled here; one settled on another device, and synced in, moves to its folded group.
import { resettable } from './moduleState'

// Per habit: the latest write that landed, and the writes still running. A write that lands
// raises the first; one that changed nothing or failed only leaves the second, so overlapping
// writes never bring back a mark another one took away.
const landed = new Map<string, number>()
const pending = new Map<string, Set<number>>()
let tick = 0
resettable('habits.touchedHere', () => { landed.clear(); pending.clear(); tick = 0 })

/**
 * Records that today's day of `seriesId` is being settled here, now. Returns what ends the
 * attempt: `true` keeps the mark (the write landed), `false` drops it (it changed nothing).
 */
export function touchHabit(seriesId: string): (kept: boolean) => void {
  const mine = ++tick
  const running = pending.get(seriesId) ?? new Set<number>()
  running.add(mine)
  pending.set(seriesId, running)
  return (kept) => {
    if (!running.delete(mine)) return
    if (!running.size) pending.delete(seriesId)
    if (kept) landed.set(seriesId, Math.max(landed.get(seriesId) ?? 0, mine))
  }
}

/** A mark of now: habits touched after it were acted on here since. */
export function touchMark(): number {
  return tick
}

/** Whether `seriesId` was acted on here after `mark`. */
export function touchedSince(seriesId: string, mark: number): boolean {
  return Math.max(landed.get(seriesId) ?? 0, ...(pending.get(seriesId) ?? [])) > mark
}

/**
 * Runs a write that settles today's day of `seriesId` here, marked before it lands (so the
 * list it renders keeps the habit in place) and unmarked when it wrote nothing or failed.
 */
export async function settledHere<R extends { entry?: unknown } | null | undefined>(seriesId: string, write: () => Promise<R>): Promise<R> {
  const end = touchHabit(seriesId)
  try {
    const r = await write()
    end(!!r?.entry)
    return r
  } catch (err) {
    end(false)
    throw err
  }
}
