import { describe, expect, it } from 'vitest'
import { amountsOf } from './habits'
import type { HabitTally } from './types'

const tally = (series_id: string, date: string, count: number, device = 'd'): HabitTally =>
  ({ id: `${series_id}-${date}-${count}-${device}`, series_id, date, device, count, created_at: 0, deleted_at: null, _clock: {} }) as unknown as HabitTally

describe('amountsOf reads only the lineage it is asked for', () => {
  it('sums its own series and ignores unrelated tally history', () => {
    const unrelated = Array.from({ length: 5000 }, (_, i) => tally(`other-${i % 50}`, '2026-12-20', 1))
    const tallies = [...unrelated, tally('a', '2026-12-20', 2), tally('a2', '2026-12-20', 3), tally('b', '2026-12-20', 7)]
    expect(amountsOf(new Set(['a', 'a2']), tallies).get('2026-12-20')).toBe(5)
    expect(amountsOf(new Set(['b']), tallies).get('2026-12-20')).toBe(7)
    expect(amountsOf(new Set(['none']), tallies).size).toBe(0)
  })
  it('reads a new tally list afresh', () => {
    const first = [tally('a', '2026-12-20', 2)]
    expect(amountsOf(new Set(['a']), first).get('2026-12-20')).toBe(2)
    expect(amountsOf(new Set(['a']), [...first, tally('a', '2026-12-20', 1, 'e')]).get('2026-12-20')).toBe(3)
  })
})
