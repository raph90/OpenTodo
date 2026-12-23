import { describe, expect, it } from 'vitest'
import { apportion } from './apportion'

const sum = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x, 0) * 10) / 10

describe('apportion (stat-no-other)', () => {
  it('keeps each value to tenths when they already add up', () => {
    expect(apportion([0.3, 0.4, 2.3], 3)).toEqual([0.3, 0.4, 2.3])
  })
  it('gives the rounding left over to the rows it moves least', () => {
    // 1.44 + 1.44 + 1.44 = 4.32: shown 1.4 each is 4.2; the total 4 takes 0.2 off.
    const out = apportion([1.44, 1.44, 1.44], 4)
    expect(sum(out)).toBe(4)
    expect(out.every((x) => Math.abs(x - 1.44) < 0.2)).toBe(true)
    // Small actions keep their own rows instead of vanishing into Other.
    expect(apportion([0.34, 0.33, 0.32, 2.2], 3)).toEqual([0.3, 0.3, 0.3, 2.1])
  })
  it('works with negatives and an empty list', () => {
    const out = apportion([-0.36, 1.26, -2.31], -1)
    expect(sum(out)).toBe(-1)
    expect(apportion([], 0)).toEqual([])
  })
})

it('never loops on values past what tenths count exactly (PR 165 review)', () => {
  expect(apportion([1e308, 1e308], 2e308)).toHaveLength(2)
  expect(apportion([Number.NaN, 1], 1)).toHaveLength(2)
  expect(apportion([1, 2], Number.POSITIVE_INFINITY)).toEqual([1, 2])
  expect(apportion([0, 0], 1e15)).toEqual([0, 0])
})
