import { describe, expect, it } from 'vitest'
import { RADAR_TAPPABLE, radarLabel, radarPoints, scoreColor } from './statRadar'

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
  // Each label's tap area at its widest and 44 px tall, in a box of `size` px.
  // Past RADAR_TAPPABLE a label is one line of text (meta size, tight leading: under 18 px) rather than a 44 px button.
  const boxes = (n: number, size: number) => radarPoints(Array(n).fill(50)).map((p) => {
    const l = radarLabel(p, n)
    const w = (l.maxWidth / 100) * size, h = n > RADAR_TAPPABLE ? 18 : 44
    const x0 = (l.left / 100) * size - (l.x === 'right' ? 0 : l.x === 'left' ? w : w / 2)
    const y0 = (l.top / 100) * size - (l.y === 'down' ? 0 : l.y === 'up' ? h : h / 2)
    return { x0, x1: x0 + w, y0, y1: y0 + h }
  })
  const overlaps = (n: number, size: number) => {
    const b = boxes(n, size)
    const hit: [number, number][] = []
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (Math.min(b[i].x1, b[j].x1) - Math.max(b[i].x0, b[j].x0) > 1 && Math.min(b[i].y1, b[j].y1) - Math.max(b[i].y0, b[j].y0) > 1) hit.push([i, j])
    }
    return hit
  }

  it('no two tap areas overlap, for every count of tappable spokes, down to a 320 px phone', () => {
    for (let n = 3; n <= RADAR_TAPPABLE; n++) for (const size of [256, 324, 448]) expect(overlaps(n, size), `${n} spokes in ${size} px`).toEqual([])
  })

  it('no two one-line labels overlap past 8 spokes, down to a 320 px phone', () => {
    for (let n = RADAR_TAPPABLE + 1; n <= 12; n++) for (const size of [256, 324, 448]) expect(overlaps(n, size), `${n} spokes in ${size} px`).toEqual([])
  })

  it('every label stays inside the box', () => {
    for (let n = 3; n <= 12; n++) for (const b of boxes(n, 324)) {
      expect(b.x0).toBeGreaterThanOrEqual(-0.5)
      expect(b.x1).toBeLessThanOrEqual(324.5)
    }
  })
})

