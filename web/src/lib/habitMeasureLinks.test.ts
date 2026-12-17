import { describe, expect, it } from 'vitest'
import { linkChanges, readingChanges } from './habitMeasureLinks'

describe('habit measure readings', () => {
  it('distinguishes no suggestion from a suggested zero', () => {
    const changes = linkChanges('habit', [{ id: 'm1', preset: null }, { id: 'm2', preset: 0 }], 100)
    expect(changes.map((c) => c.patch.preset)).toEqual([null, 0])
    expect(changes.every((c) => c.entity === 'effect')).toBe(true)
  })

  it('keeps individual check-ins separate, but replaying a submission uses the same rows', () => {
    const values = [{ id: 'weight', value: 65 }, { id: 'training', value: 30 }]
    const first = readingChanges('first', '2026-03-09', values, 100)
    expect(first.map((c) => c.patch.value)).toEqual([65, 30])
    expect(new Set(first.map((c) => c.entityId)).size).toBe(2)
    expect(readingChanges('first', '2026-03-09', values, 100)).toEqual(first)
    expect(readingChanges('second', '2026-03-09', values, 200)[0].entityId).not.toBe(first[0].entityId)
  })
})
