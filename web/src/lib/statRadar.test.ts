import { describe, expect, it } from 'vitest'
import { radarCollides, radarFit, radarLabelBoxes, radarPoints, scoreColor } from './statRadar'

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

describe('radar labels (radar-labels)', () => {
  const sizes = [256, 324, 448]
  it('no two labels overlap, tap areas up to 8 spokes and one line past, at default text down to a 320 px phone', () => {
    for (let n = 3; n <= 12; n++) for (const size of sizes) expect(radarCollides(n, size, 16), `${n} spokes in ${size} px`).toBe(false)
  })

  it('draws only as many spokes as fit: larger text on a narrow phone draws fewer, and those never overlap', () => {
    expect(radarFit(12, 324, 16)).toBe(12)
    expect(radarFit(12, 256, 32)).toBeLessThan(12)
    for (const size of sizes) for (const line of [14, 16, 18, 20, 24, 28, 32]) {
      const n = radarFit(12, size, line)
      expect(n === 3 || !radarCollides(n, size, line), `${n} spokes in ${size} px at ${line} px lines`).toBe(true)
    }
    expect(radarFit(5, 256, 32)).toBeLessThanOrEqual(5)
    expect(radarFit(2, 324, 16)).toBe(2)
  })

  it('every label stays inside the box', () => {
    for (let n = 3; n <= 12; n++) for (const b of radarLabelBoxes(n, 324, 16)) {
      expect(b.x0).toBeGreaterThanOrEqual(-0.5)
      expect(b.x1).toBeLessThanOrEqual(324.5)
    }
  })
})
