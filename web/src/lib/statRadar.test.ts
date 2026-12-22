import { describe, expect, it } from 'vitest'
import { radarPoints, scoreColor } from './statRadar'

describe('radarPoints (stat-radar)', () => {
  it('spokes run clockwise from the top; a score sits out along its spoke, clamped to 0–100; no score sits at the centre', () => {
    const p = radarPoints([50, 100, 130, null])
    expect(p.map(({ x, y }) => [x, y])).toEqual([[0, -1], [1, 0], [0, 1], [-1, 0]])
    expect(p.map((q) => q.r)).toEqual([0.5, 1, 1, 0])
    expect(radarPoints([-10, 0, 25]).map((q) => q.r)).toEqual([0, 0, 0.25])
  })
})

describe('scoreColor (stat-radar)', () => {
  it('green at 100, amber at 66, red at 33, mixed between', () => {
    expect(scoreColor(100)).toBe('var(--ot-hue-green-solid)')
    expect(scoreColor(120)).toBe('var(--ot-hue-green-solid)')
    expect(scoreColor(66)).toBe('color-mix(in oklch, var(--ot-hue-green-solid) 0%, var(--ot-hue-yellow-solid))')
    expect(scoreColor(83)).toBe('color-mix(in oklch, var(--ot-hue-green-solid) 50%, var(--ot-hue-yellow-solid))')
    expect(scoreColor(50)).toBe('color-mix(in oklch, var(--ot-hue-yellow-solid) 52%, var(--ot-hue-red-solid))')
    expect(scoreColor(33)).toBe('var(--ot-hue-red-solid)')
    expect(scoreColor(0)).toBe('var(--ot-hue-red-solid)')
    expect(scoreColor(null)).toBe('var(--ot-faint)')
  })
})
