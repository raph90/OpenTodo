// The stats radar (stat-radar): where each stat's spoke points and how far out its score sits,
// and the colour a score takes, green at 100 through amber at 66 to red at 33 and below.

/** The most spokes a radar draws; the rest are named under it. */
export const RADAR_MAX = 12

/** The most spokes named around the radar; past it the names move to a legend. */
export const RADAR_LABELLED = 6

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
