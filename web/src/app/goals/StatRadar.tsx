// A radar of stats (stat-radar): one spoke per stat, its score out along it, each spoke and point
// coloured by its score; each spoke's tip names its stat and score and opens it (radar-labels).
import { radarPoints, RADAR_MAX, scoreColor } from '../../lib/statRadar'
import type { StatView } from '../../lib/statViews'
import { t } from '../../lib/i18n'
import { navigate } from '../router'
import { scoreText } from './StatParts'

/** Draws nothing for fewer than three stats: two spokes are not a shape. */
export function StatRadar({ views, label }: { views: readonly StatView[]; label: string }) {
  if (views.length < 3) return null
  const shown = views.slice(0, RADAR_MAX)
  const points = radarPoints(shown.map((v) => v.summary.level))
  const at = (p: { x: number; y: number }, r: number) => `${p.x * r},${p.y * r}`
  // Many spokes draw a smaller plot: their labels need the room around it. Half the plot's width, and the labels' distance, in % of the box.
  const many = shown.length > 8
  const half = many ? 22 : 26
  const reach = half + 3
  return (
    <section className="surface-card mb-4 p-4" aria-label={label} data-stat-radar>
      <div className="relative mx-auto aspect-square w-full max-w-sm sm:max-w-md">
        <svg className={`absolute overflow-visible ${many ? 'inset-[28%] size-[44%]' : 'inset-[24%] size-[52%]'}`} viewBox="-1 -1 2 2" aria-hidden="true">
          {[1 / 3, 2 / 3, 1].map((r) => (
            <polygon key={r} points={points.map((p) => at(p, r)).join(' ')} fill="none"
              className="stroke-(--ot-border-soft)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          {points.map((p, i) => (
            <line key={shown[i].stat.id} x1="0" y1="0" x2={p.x * p.r} y2={p.y * p.r} stroke={scoreColor(shown[i].summary.level)}
              strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" data-radar-spoke={shown[i].stat.id} />
          ))}
          <polygon points={points.map((p) => at(p, p.r)).join(' ')} className="fill-current stroke-current text-muted"
            fillOpacity="0.12" strokeWidth="1" vectorEffect="non-scaling-stroke" data-radar-shape />
          {points.map((p, i) => (
            <circle key={shown[i].stat.id} cx={p.x * p.r} cy={p.y * p.r} r="0.035" fill={scoreColor(shown[i].summary.level)} />
          ))}
        </svg>
        {shown.map((v, i) => {
          const p = points[i]
          // Just past the outer ring, on the drawing's spokes (physical: they do not mirror). The label grows
          // away from the plot: right of a spoke on the right, left of one on the left, centred at top and bottom.
          const left = 50 + p.x * reach
          // As wide as the room between the tip and the box's edge, so a long name wraps rather than leaves the card.
          // A label at the top or bottom is centred: no wider than the space its neighbours, growing sideways, leave it.
          const room = p.x > 0.25 ? 100 - left : p.x < -0.25 ? left : Math.min(2 * Math.min(left, 100 - left), 2 * reach * Math.sin((2 * Math.PI) / shown.length))
          const place = { left: `${left}%`, top: `${50 + p.y * reach}%`, maxWidth: `${Math.min(room, 40)}%` }
          const x = p.x > 0.25 ? 'translate-x-0 justify-start text-start' : p.x < -0.25 ? '-translate-x-full justify-end text-end' : '-translate-x-1/2 justify-center text-center'
          const y = p.y < -0.25 ? '-translate-y-full' : p.y > 0.25 ? 'translate-y-0' : '-translate-y-1/2'
          return (
            <button key={v.stat.id} type="button" style={place} data-radar-stat={v.stat.id}
              onClick={() => navigate({ view: 'goals', tab: 'stats', stat: v.stat.id })}
              aria-label={t('Open {name}, {score}', { name: v.stat.title, score: scoreText(v.summary.level) })}
              className={`absolute flex min-h-11 items-center gap-1 rounded-control px-1 hover:bg-hover ${x} ${y}`}>
              {/* The name and its score on one line, two for a long name: three would stack into the next label. */}
              <span className="line-clamp-2 min-w-0 break-words text-meta leading-tight text-default">{v.stat.title}</span>
              <span className="shrink-0 text-meta font-medium tabular-nums text-strong" data-radar-score={v.stat.id}>{scoreText(v.summary.level)}</span>
            </button>
          )
        })}
      </div>
      {views.length > shown.length && <p className="mt-2 text-center text-meta text-muted">{t('{n, plural, one {# more stat in the list} other {# more stats in the list}}', { n: views.length - shown.length })}</p>}
    </section>
  )
}
