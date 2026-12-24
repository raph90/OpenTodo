// The stats radar (stat-radar): where each stat's spoke points and how far out its score sits,
// and the colour a score takes, green at 100 through amber at 66 to red at 33 and below.

/** The most spokes a radar draws; the rest are named under it. */
export const RADAR_MAX = 12

export interface RadarPoint {
  /** Unit-circle position of the spoke's end, x right and y down, the first spoke straight up. */
  x: number
  y: number
  /** How far out the score sits, 0 at the centre to 1 at 100 (clamped). */
  r: number
}

/** One spoke per score, clockwise from the top; a missing score sits at the centre. */
export function radarPoints(scores: readonly (number | null)[]): RadarPoint[] {
  const n = scores.length
  return scores.map((s, i) => {
    const a = (2 * Math.PI * i) / n - Math.PI / 2
    return { x: round(Math.cos(a)), y: round(Math.sin(a)), r: s === null ? 0 : Math.min(1, Math.max(0, s / 100)) }
  })
}

const round = (v: number) => Math.round(v * 1e6) / 1e6

/** Past this many spokes the plot draws smaller and the labels are text, not buttons: neighbouring tips sit closer than a tap target is tall. */
export const RADAR_TAPPABLE = 8

/** Where a spoke's label sits, in % of the radar's square box, and which way it grows from there (radar-labels). */
export interface RadarLabel {
  left: number
  top: number
  /** The most it may be wide: the room to the box's edge, or for a centred label the gap its neighbours leave. */
  maxWidth: number
  x: 'right' | 'left' | 'centre'
  y: 'up' | 'down' | 'middle'
}

/** The label of spoke `p` of `n`: just past the outer ring, growing away from the plot. */
export function radarLabel(p: Pick<RadarPoint, 'x' | 'y'>, n: number): RadarLabel {
  const reach = n > RADAR_TAPPABLE ? 25 : 29
  const left = 50 + p.x * reach
  const x = p.x > 0.25 ? 'right' : p.x < -0.25 ? 'left' : 'centre'
  const room = x === 'right' ? 100 - left : x === 'left' ? left : Math.min(2 * Math.min(left, 100 - left), 2 * reach * Math.sin((2 * Math.PI) / n))
  return { left, top: 50 + p.y * reach, maxWidth: Math.min(room, 40), x, y: p.y < -0.25 ? 'up' : p.y > 0.25 ? 'down' : 'middle' }
}

/** A score's colour as CSS: green at 100 and over, amber (the yellow hue) at 66, red at 33 and below, mixed between. */
export function scoreColor(score: number | null): string {
  if (score === null) return 'var(--ot-faint)'
  const hue = (name: string) => `var(--ot-hue-${name}-solid)`
  if (score >= 100) return hue('green')
  if (score <= 33) return hue('red')
  const [from, to, lo, hi] = score >= 66 ? ['green', 'yellow', 66, 100] : ['yellow', 'red', 33, 66]
  const pct = Math.round(((score - lo) / (hi - lo)) * 100)
  return `color-mix(in oklch, ${hue(from)} ${pct}%, ${hue(to)})`
}

/** Each label's box in px in a `size` px square, `height` px tall, at its widest (radar-labels). */
export function radarLabelBoxes(n: number, size: number, height: number): { x0: number; x1: number; y0: number; y1: number }[] {
  return radarPoints(Array<number>(n).fill(50)).map((p) => {
    const l = radarLabel(p, n)
    const w = (l.maxWidth / 100) * size
    const x0 = (l.left / 100) * size - (l.x === 'right' ? 0 : l.x === 'left' ? w : w / 2)
    const y0 = (l.top / 100) * size - (l.y === 'down' ? 0 : l.y === 'up' ? height : height / 2)
    return { x0, x1: x0 + w, y0, y1: y0 + height }
  })
}

/**
 * Whether two of `n` labels would overlap in a `size` px box with text lines `line` px tall: a tappable
 * label is two lines and at least a 44 px tap area, a dense one a single line.
 */
export function radarCollides(n: number, size: number, line: number): boolean {
  const b = radarLabelBoxes(n, size, n > RADAR_TAPPABLE ? line : Math.max(44, 2 * line))
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (Math.min(b[i].x1, b[j].x1) - Math.max(b[i].x0, b[j].x0) > 1 && Math.min(b[i].y1, b[j].y1) - Math.max(b[i].y0, b[j].y0) > 1) return true
  }
  return false
}

/** How many of `total` stats the radar draws: the most, up to RADAR_MAX, whose labels fit; never fewer than three. */
export function radarFit(total: number, size: number, line: number): number {
  for (let n = Math.min(total, RADAR_MAX); n > 3; n--) if (!radarCollides(n, size, line)) return n
  return Math.min(total, 3)
}

