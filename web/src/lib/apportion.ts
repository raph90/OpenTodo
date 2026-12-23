// Rows that add up to their total as shown (fork change stat-no-other): each value rounded
// to tenths, and the rounding left over given to the rows it moves least, one tenth at a
// time, so no "Other" row has to make up the difference.

/** The most tenths handed out one at a time: far beyond any real breakdown. */
const MAX_STEPS = 100_000

/** `values` to tenths, summing exactly to `total` (itself a whole number of tenths). */
export function apportion(values: readonly number[], total: number): number[] {
  const want = Math.round(total * 10)
  const tenths = values.map((v) => Math.round(v * 10))
  let diff = want - tenths.reduce((s, n) => s + n, 0)
  if (!values.length) return []
  // Values past what tenths can count exactly (an overflowed effect, PR 165 review): each is
  // shown rounded as it is, never apportioned, so the loop below cannot run without end.
  if (!Number.isSafeInteger(diff) || !tenths.every(Number.isSafeInteger) || Math.abs(diff) > MAX_STEPS) return tenths.map((n) => n / 10)
  while (diff !== 0) {
    const step = Math.sign(diff)
    // The row whose shown value is furthest behind its real one in this direction.
    let best = 0
    for (let i = 1; i < values.length; i++) {
      if ((values[i] * 10 - tenths[i]) * step > (values[best] * 10 - tenths[best]) * step) best = i
    }
    tenths[best] += step
    diff -= step
  }
  return tenths.map((n) => n / 10)
}
