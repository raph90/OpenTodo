// A radar of stats (stat-radar): one spoke per stat, its score out along it, each spoke and point
// coloured by its score; each spoke's tip names its stat and score and opens it (radar-labels).
import { type PointerEvent, type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { radarFit, radarLabel, radarPoints, RADAR_TAPPABLE, scoreColor } from '../../lib/statRadar'
import type { StatView } from '../../lib/statViews'
import { t } from '../../lib/i18n'
import { navigate } from '../router'
import { scoreText } from './StatParts'

/** Draws nothing for fewer than three stats: two spokes are not a shape. */
export function StatRadar({ views, label, tip }: { views: readonly StatView[]; label: string; /** A mouse over the chart shows the nearest stat's card. */ tip?: (v: StatView) => ReactNode }) {
  // The box's width and a label line's height, so the radar draws only as many spokes as fit (radar-labels).
  const boxRef = useRef<HTMLDivElement>(null)
  const lineRef = useRef<HTMLSpanElement>(null)
  const [room, setRoom] = useState({ size: 324, line: 16 })
  const drawn = views.length >= 3
  useLayoutEffect(() => {
    const box = boxRef.current, line = lineRef.current
    if (!box) return
    const measure = () => setRoom({ size: box.clientWidth || 324, line: line?.offsetHeight || 16 })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(box)
    if (line) ro.observe(line)
    return () => ro.disconnect()
  }, [drawn])
  // The spoke nearest the mouse, by direction from the centre (a mouse only: a touch opens a stat by its label).
  const [hover, setHover] = useState<number | null>(null)
  if (!drawn) return null
  const shown = views.slice(0, radarFit(views.length, room.size, room.line))
  const points = radarPoints(shown.map((v) => v.summary.level))
  const at = (p: { x: number; y: number }, r: number) => `${p.x * r},${p.y * r}`
  // Many spokes draw a smaller plot: their labels need the room around it.
  const many = shown.length > RADAR_TAPPABLE
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!tip || e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2)
    const d = Math.hypot(dx, dy)
    // Near the centre every direction is close: nothing is picked there.
    if (d < r.width * 0.04) { setHover(null); return }
    let best = 0
    points.forEach((p, i) => { if (p.x * dx + p.y * dy > points[best].x * dx + points[best].y * dy) best = i })
    setHover(best)
  }
  // The card stands over the hovered point, in the drawing's box (the plot's inset and size, as on the svg).
  const [inset, size] = many ? [28, 44] : [24, 52]
  const pointAt = (i: number) => ({ left: `${inset + ((points[i].x * points[i].r + 1) / 2) * size}%`, top: `${inset + ((points[i].y * points[i].r + 1) / 2) * size}%` })
  return (
    <section className="surface-card mb-4 p-4" aria-label={label} data-stat-radar>
      <div ref={boxRef} className="relative mx-auto aspect-square w-full max-w-sm sm:max-w-md" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        <span ref={lineRef} className="invisible absolute text-meta leading-tight" aria-hidden="true">M</span>
        <svg className={`absolute overflow-visible ${many ? 'inset-[28%] size-[44%]' : 'inset-[24%] size-[52%]'}`} viewBox="-1 -1 2 2" aria-hidden="true">
          {[1 / 3, 2 / 3, 1].map((r) => (
            <polygon key={r} points={points.map((p) => at(p, r)).join(' ')} fill="none"
              className="stroke-(--ot-border-soft)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          {points.map((p, i) => (
            <line key={shown[i].stat.id} x1="0" y1="0" x2={p.x * p.r} y2={p.y * p.r} stroke={scoreColor(shown[i].summary.level)}
              strokeWidth={hover === i ? 4 : 2} strokeLinecap="round" vectorEffect="non-scaling-stroke" data-radar-spoke={shown[i].stat.id} />
          ))}
          <polygon points={points.map((p) => at(p, p.r)).join(' ')} className="fill-current stroke-current text-muted"
            fillOpacity="0.12" strokeWidth="1" vectorEffect="non-scaling-stroke" data-radar-shape />
          {points.map((p, i) => (
            <circle key={shown[i].stat.id} cx={p.x * p.r} cy={p.y * p.r} r={hover === i ? 0.06 : 0.035} fill={scoreColor(shown[i].summary.level)} />
          ))}
        </svg>
        {shown.map((v, i) => {
          // Just past the outer ring, growing away from the plot (lib/statRadar radarLabel).
          const l = radarLabel(points[i], shown.length)
          const place = { left: `${l.left}%`, top: `${l.top}%`, maxWidth: `${l.maxWidth}%` }
          // physical: the labels sit on the drawing's spokes, which do not mirror right to left.
          const x = l.x === 'right' ? 'translate-x-0 justify-start text-start' : l.x === 'left' ? '-translate-x-full justify-end text-end' : '-translate-x-1/2 justify-center text-center'
          const y = l.y === 'up' ? '-translate-y-full' : l.y === 'down' ? 'translate-y-0' : '-translate-y-1/2'
          // The name and its score on one line, two for a long name; past 8 spokes one, as neighbouring tips sit closer than two lines are tall.
          // No reading is a dash on screen, so a side label keeps its room for the name; it is read in full.
          const score = v.summary.level === null ? '–' : scoreText(v.summary.level)
          const parts = <>
            <span className={`min-w-0 text-meta leading-tight text-default ${many ? 'truncate' : 'line-clamp-2 break-words'}`}>{v.stat.title}</span>
            <span className="shrink-0 text-meta font-medium tabular-nums text-strong" data-radar-score={v.stat.id}>{score}</span>
          </>
          const box = `absolute flex items-center gap-1 px-1 ${x} ${y}`
          // Past 8 spokes neighbouring tips sit closer than a tap target is tall: the labels are text, and the list opens a stat.
          if (many) return (
            <div key={v.stat.id} style={place} data-radar-stat={v.stat.id} className={box}
              role="img" aria-label={t('{name}, {score}', { name: v.stat.title, score: scoreText(v.summary.level) })}>{parts}</div>
          )
          return (
            <button key={v.stat.id} type="button" style={place} data-radar-stat={v.stat.id}
              onClick={() => navigate({ view: 'goals', tab: 'stats', stat: v.stat.id })}
              aria-label={t('Open {name}, {score}', { name: v.stat.title, score: scoreText(v.summary.level) })}
              className={`${box} min-h-11 rounded-control hover:bg-hover`}>{parts}</button>
          )
        })}
        {/* The list says the same for a screen reader: the card is for the eye. */}
        {tip && hover !== null && hover < shown.length && (
          // A long name wraps within the card, and a point near a side anchors the card to that side, so it stays in the box (PR 190 review).
          // physical: the card sits over a point of the drawing, which does not mirror right to left.
          <div aria-hidden className={`pointer-events-none absolute z-raised w-max max-w-56 -translate-y-[calc(100%+0.75rem)] rounded-control border border-strong bg-pop px-3 py-2 text-meta shadow-2 ${points[hover].x * points[hover].r < -0.3 ? '-translate-x-6' : points[hover].x * points[hover].r > 0.3 ? 'translate-x-[calc(-100%+1.5rem)]' : '-translate-x-1/2'}`} style={pointAt(hover)} data-radar-tip={shown[hover].stat.id}>
            {tip(shown[hover])}
          </div>
        )}
      </div>
      {views.length > shown.length && <p className="mt-2 text-center text-meta text-muted">{t('{n, plural, one {# more stat in the list} other {# more stats in the list}}', { n: views.length - shown.length })}</p>}
    </section>
  )
}
