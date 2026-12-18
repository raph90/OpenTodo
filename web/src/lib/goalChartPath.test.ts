import { expect, it } from 'vitest'
import { goalChartPath } from './goalChartPath'

it('passes through unevenly spaced readings without reversing between them', () => {
  const points: [number, number][] = [[0, 0], [1, 50], [10, 52], [11, 30], [20, 30]]
  const path = goalChartPath(points)
  expect(path).toMatch(/^M0,0/)
  const curves = [...path.matchAll(/C([^CML]+)/g)]
  expect(curves).toHaveLength(points.length - 1)
  curves.forEach(([, coords], i) => {
    const [x1, y1, x2, y2, x, y] = coords.trim().split(/[ ,]+/).map(Number)
    const [x0, y0] = points[i]
    expect([x, y]).toEqual(points[i + 1])
    // Ordered Bézier controls guarantee monotonicity over the entire interval.
    expect([x0, x1, x2, x]).toEqual([x0, x1, x2, x].sort((a, b) => a - b))
    expect([y0, y1, y2, y]).toEqual([y0, y1, y2, y].sort((a, b) => (y >= y0 ? a - b : b - a)))
    if (i === 1) expect(y2).toBe(y) // horizontal tangent at the peak
  })
})

it('joins readings on the same date vertically, keeping both and their neighbors', () => {
  expect(goalChartPath([[1, 2], [4, 5], [4, 1], [6, 8]])).toBe('M1,2 L4,5 L4,1 L6,8')
})

it('never extends a short series', () => {
  expect(goalChartPath([])).toBe('')
  expect(goalChartPath([[3, 5]])).toBe('M3,5')
  expect(goalChartPath([[3, 5], [7, 9]])).toBe('M3,5 L7,9')
})
