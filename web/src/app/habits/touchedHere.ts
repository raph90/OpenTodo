// The habits checked in, skipped or set on this device, in the order they were (fork:
// habits-done-today). A habit settled while its list is open stays in place only when it was
// settled here; one settled on another device, and synced in, moves to its folded group.
import { resettable } from '../../lib/moduleState'

const touched = new Map<string, number>()
let tick = 0
resettable('habits.touchedHere', () => { touched.clear(); tick = 0 })

/** Records that `seriesId` was acted on here, now. */
export function touchHabit(seriesId: string): void {
  touched.set(seriesId, ++tick)
}

/** A mark of now: habits touched after it were acted on here since. */
export function touchMark(): number {
  return tick
}

/** Whether `seriesId` was acted on here after `mark`. */
export function touchedSince(seriesId: string, mark: number): boolean {
  return (touched.get(seriesId) ?? 0) > mark
}
