// A radar of stats (stat-radar): one spoke per stat, its score out along it, each spoke and point
// coloured by its score. The names around it open each stat.
import { radarPoints, RADAR_LABELLED, RADAR_MAX, scoreColor } from '../../lib/statRadar'
import type { StatView } from '../../lib/statViews'
import { t } from '../../lib/i18n'
import { navigate } from '../router'
import { scoreText } from './StatParts'

/** Draws nothing for fewer than three stats: two spokes are not a shape. */
export function StatRadar({ views, label }: { views: readonly StatView[]; label: string }) {
  if (views.length < 3) return null
  const shown = views.slice(0, RADAR_MAX)
  const points = radarPoints(shown.map((v) => v.summary.level))
  // Past six spokes the names would crowd each other: they move to a legend.
  const dense = shown.length > RADAR_LABELLED
  const at = (p: { x: number; y: number }, r: number) => `${p.x * r},${p.y * r}`
  return (
    <section className="surface-card mb-4 p-4" aria-label={label} data-stat-radar>
      <div className="relative mx-auto aspect-square w-full max-w-xs">
        <svg className="absolute inset-[18%] size-[64%] overflow-visible" viewBox="-1 -1 2 2" aria-hidden="true">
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
          const place = { left: `${50 + p.x * 41}%`, top: `${50 + p.y * 41}%` } // physical: placed on the drawing's spokes, which do not mirror
          const score = <span className="text-meta font-medium tabular-nums text-strong">{scoreText(v.summary.level)}</span>
          // A dense radar has room for scores only: its names are in the legend under it.
          if (dense) return <span key={v.stat.id} aria-hidden="true" style={place} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" data-radar-score={v.stat.id}>{score}</span>
          return (
            <button key={v.stat.id} type="button" data-radar-stat={v.stat.id}
              aria-label={t('Open {name}, {score}', { name: v.stat.title, score: scoreText(v.summary.level) })}
              onClick={() => navigate({ view: 'goals', tab: 'stats', stat: v.stat.id })} style={place}
              className="absolute flex min-h-11 max-w-[7rem] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-control px-1 text-center hover:bg-hover">
              <span className="w-full truncate text-meta text-default">{v.stat.title}</span>
              {score}
            </button>
          )
        })}
      </div>
      {dense && (
        <ul className="mt-2 grid grid-cols-2 gap-x-4 sm:grid-cols-3" data-radar-legend>
          {shown.map((v) => (
            <li key={v.stat.id} className="min-w-0">
              <button type="button" data-radar-stat={v.stat.id} onClick={() => navigate({ view: 'goals', tab: 'stats', stat: v.stat.id })}
                aria-label={t('Open {name}, {score}', { name: v.stat.title, score: scoreText(v.summary.level) })}
                className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-control px-1 text-start hover:bg-hover">
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: scoreColor(v.summary.level) }} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-meta text-default">{v.stat.title}</span>
                <span className="text-meta font-medium tabular-nums text-strong">{scoreText(v.summary.level)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {views.length > shown.length && <p className="mt-2 text-center text-meta text-muted">{t('{n, plural, one {# more stat in the list} other {# more stats in the list}}', { n: views.length - shown.length })}</p>}
    </section>
  )
}
