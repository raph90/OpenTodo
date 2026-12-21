// The habits whose today was checked in, skipped or set on this device, in the order they were (fork:
// habits-done-today). A habit settled while its list is open stays in place only when it was
// settled here; one settled on another device, and synced in, moves to its folded group.
import { resettable } from './moduleState'

const touched = new Map<string, number>()
let tick = 0
resettable('habits.touchedHere', () => { touched.clear(); tick = 0 })

/**
 * Records that today's day of `seriesId` is being settled here, now. Returns what takes the
 * mark back, for a write that turns out to change nothing.
 */
export function touchHabit(seriesId: string): () => void {
  const was = touched.get(seriesId)
  const mine = ++tick
  touched.set(seriesId, mine)
  return () => {
    if (touched.get(seriesId) !== mine) return
    if (was === undefined) touched.delete(seriesId)
    else touched.set(seriesId, was)
  }
}

/** A mark of now: habits touched after it were acted on here since. */
export function touchMark(): number {
  return tick
}

/** Whether `seriesId` was acted on here after `mark`. */
export function touchedSince(seriesId: string, mark: number): boolean {
  return (touched.get(seriesId) ?? 0) > mark
}

/**
 * Runs a write that settles today's day of `seriesId` here, marked before it lands (so the
 * list it renders keeps the habit in place) and unmarked when it wrote nothing or failed.
 */
export async function settledHere<R extends { entry?: unknown } | null | undefined>(seriesId: string, write: () => Promise<R>): Promise<R> {
  const undo = touchHabit(seriesId)
  try {
    const r = await write()
    if (!r?.entry) undo()
    return r
  } catch (err) {
    undo()
    throw err
  }
}
