type Point = readonly [x: number, y: number]

// Use the shallower neighboring slope; at a peak or plateau the tangent is flat.
// This keeps both Bézier controls inside their interval, even for uneven dates.
function tangent(slope: number, neighbor: number | undefined): number {
  if (neighbor === undefined) return slope
  if (Math.sign(slope) !== Math.sign(neighbor)) return 0
  return Math.sign(slope) * Math.min(Math.abs(slope), Math.abs(neighbor))
}

export function goalChartPath(points: readonly Point[], gapBefore?: (index: number) => boolean): string {
  if (!points.length) return ''
  const slopes = points.slice(1).map(([x, y], i) => {
    if (gapBefore?.(i + 1)) return undefined
    const [prevX, prevY] = points[i]
    return x > prevX ? (y - prevY) / (x - prevX) : undefined
  })
  let path = `M${points[0]}`
  for (let i = 0; i < slopes.length; i++) {
    const [x0, y0] = points[i]
    const [x1, y1] = points[i + 1]
    const slope = slopes[i]
    const before = slopes[i - 1]
    const after = slopes[i + 1]
    if (gapBefore?.(i + 1)) {
      path += ` M${x1},${y1}`
    } else if (slope === undefined || (before === undefined && after === undefined)) {
      path += ` L${x1},${y1}`
    } else {
      const dx = (x1 - x0) / 3
      path += ` C${x0 + dx},${y0 + dx * tangent(slope, before)} ${x1 - dx},${y1 - dx * tangent(slope, after)} ${x1},${y1}`
    }
  }
  return path
}
