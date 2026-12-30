// A goal's progress chart against its target line (fork: goal-target-line). Hand-made
// SVG on the chart tokens, like the Statistics line chart: the real data solid in the
// chart hue over a faint wash, the on-pace line dashed in the neutral, hairline
// gridlines, a quiet "today" marker, the target's value and date at the right edge and
// a one-line status under the drawing. The drawing is an image named by its summary;
// its points are one roving tab stop (arrow keys, Home, End) and show a tooltip on
// hover, focus or a tap. Nothing is animated, so reduced motion needs nothing more.
// Lines with a left or right offset say `// physical:` (the time axis runs left to right in the dir="ltr" box, arabic-rtl D8).
import { type KeyboardEvent, type PointerEvent, useId, useRef, useState } from 'react'
import { daysBetweenISO, formatShort } from '../../lib/dates'
import { formatMinutes } from '../../lib/duration'
import { DURATION_UNIT } from '../../lib/goals'
import type { GoalChart as Chart } from '../../lib/goalChart'
import { goalChartPath } from '../../lib/goalChartPath'
import { currentLocale, t } from '../../lib/i18n'
import { unitLeads } from '../../lib/measures'

const num = (v: number, compact = false) =>
  new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : 1, ...(compact && Math.abs(v) >= 10_000 ? { notation: 'compact' } : {}) }).format(v)

/** A value in the chart's unit: "67 kg", "40 %" (the locale's percent). */
function chartValue(c: Pick<Chart, 'percent' | 'unit'>, v: number, compact = false): string {
  if (c.unit === DURATION_UNIT) return formatMinutes(v)
  if (c.percent) return new Intl.NumberFormat(currentLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(v / 100)
  // A currency symbol goes before the number (measures: Units and formats).
  if (c.unit && unitLeads(c.unit)) return `${v < 0 ? '−' : ''}${c.unit}${num(Math.abs(v), compact)}`
  return c.unit ? `${num(v, compact)} ${c.unit}` : num(v, compact)
}

/** The line under the chart: "Today 67 kg · on pace 66 kg · 1 kg behind pace", or against a level line "Today 9,000 steps · target 10,000 steps · 1,000 steps off target". */
function chartStatus(c: Chart): string {
  const { now, pace, delta, state } = c.status
  const parts: string[] = []
  if (now === null) parts.push(t('No entries yet'))
  else if (c.mean !== null) parts.push(t('Average {value}', { value: chartValue(c, c.mean) }))
  else if (c.milestone) parts.push(t('Best {value}', { value: chartValue(c, now) }))
  else if (c.today === null) parts.push(t('{date}: {value}', { date: formatShort(c.end), value: chartValue(c, now) }))
  else parts.push(t('Today {value}', { value: chartValue(c, now) }))
  if (pace !== null && state !== 'reached') parts.push(c.level ? t('target {value}', { value: chartValue(c, pace) }) : t('on pace {value}', { value: chartValue(c, pace) }))
  if (state === 'reached') parts.push(t('target reached'))
  else if (state === 'on') parts.push(t('on target'))
  else if (delta !== null && state === 'behind' && c.level) parts.push(t('{value} off target', { value: chartValue(c, Math.abs(delta)) }))
  else if (delta !== null && state === 'behind') parts.push(t('{value} behind pace', { value: chartValue(c, Math.abs(delta)) }))
  else if (delta !== null && state === 'ahead') parts.push(t('{value} ahead of pace', { value: chartValue(c, Math.abs(delta)) }))
  return parts.join(' · ')
}

/** The target as "80 kg · 1 Mar" for the summary; the plot label drops the date (the x axis shows it). */
function targetText(c: Chart, withDate: boolean): string | null {
  if (c.targetValue === null) return null
  const v = chartValue(c, c.targetValue)
  return withDate && c.targetDate ? `${v} · ${formatShort(c.targetDate)}` : v
}

export function GoalChart({ chart: c }: { chart: Chart }) {
  const gradient = `goal-area-${useId().replace(/[^\w-]/g, '')}`
  const box = useRef<HTMLDivElement>(null)
  const points = useRef(new Map<number, HTMLButtonElement>())
  const [active, setActive] = useState<number | null>(null)
  const [cursor, setCursor] = useState(Math.max(0, c.actual.length - 1))

  const span = Math.max(1, daysBetweenISO(c.start, c.end))
  const x = (date: string) => Math.max(0, Math.min(100, (daysBetweenISO(c.start, date) / span) * 100))
  const range = c.yMax - c.yMin || 1
  const y = (v: number) => ((c.yMax - v) / range) * 100
  const line = (pts: Chart['actual']) => pts.map((p) => `${x(p.date).toFixed(2)},${y(p.value).toFixed(2)}`).join(' ')
  const gapBefore = (i: number) => !!c.bands && i > 0 && i < c.actual.length && daysBetweenISO(c.actual[i - 1].date, c.actual[i].date) > 1
  const progressPath = goalChartPath(c.actual.map((p) => [x(p.date), y(p.value)]), gapBefore)

  const n = c.actual.length
  const first = c.actual[0]
  const last = c.actual[n - 1]
  const status = chartStatus(c)
  const target = targetText(c, false)
  const targetFull = targetText(c, true)
  const summary = [status, targetFull && t('Target {value}', { value: targetFull })].filter(Boolean).join('. ')
  // An Average goal's point names its own number, then the rolling value (goal-average-metric D5).
  const tip = (i: number) => c.buckets?.[i]
    ? `${formatShort(c.actual[i].date)} · ${chartValue(c, c.buckets[i].value)} · ${t('average {value}', { value: chartValue(c, c.actual[i].value) })}`
    : `${formatShort(c.actual[i].date)} · ${chartValue(c, c.actual[i].value)}`
  // A stat's chart keeps today's dot only, so its band stripes carry the meaning (stats D4).
  const dotsAll = n <= 40 && !c.bands

  // The pointer finds the nearest point by date, anywhere over the plot.
  const nearest = (e: PointerEvent<HTMLDivElement>) => {
    const r = box.current?.getBoundingClientRect()
    if (!r || n === 0 || r.width === 0) return
    const at = ((e.clientX - r.left) / r.width) * 100
    const height = ((e.clientY - r.top) / (r.height || 1)) * 100
    let best = 0
    for (let i = 1; i < n; i++) {
      const point = c.actual[i]
      const prev = c.actual[best]
      if (point.date === prev.date
        ? Math.abs(y(point.value) - height) < Math.abs(y(prev.value) - height)
        : Math.abs(x(point.date) - at) < Math.abs(x(prev.date) - at)) best = i
    }
    setActive(best)
    setCursor(best)
  }
  const move = (e: KeyboardEvent) => {
    const to = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? cursor + 1
      : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? cursor - 1
        : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null
    if (e.key === 'Escape') { setActive(null); return }
    if (to === null) return
    e.preventDefault()
    const i = Math.max(0, Math.min(n - 1, to))
    setCursor(i)
    setActive(i)
    points.current.get(i)?.focus()
  }

  const todayX = c.today ? x(c.today) : null
  const paceY = c.status.pace !== null && c.today && c.today >= c.target[0].date && c.today <= c.target[c.target.length - 1].date ? y(c.status.pace) : null
  const targetY = c.targetValue !== null ? y(c.targetValue) : null
  // Near the end the label would sit on the Today line and the pace dot: right-align it to the left of the line.
  const labelLeftOfToday = todayX !== null && todayX > 80
  const activeX = active !== null && c.actual[active] ? x(c.actual[active].date) : null

  return (
    <div className="flex flex-col" dir="ltr" data-goal-chart>
      {/* One line needs no key (a measure's chart). */}
      {(c.mean !== null || c.target.length > 0) && <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-meta text-muted" aria-hidden="true" data-goal-legend>
        <li className="flex items-center gap-1.5"><svg width="18" height="6"><line x1="1" x2="17" y1="3" y2="3" className="stroke-chart-base" strokeWidth="2" strokeLinecap="round" /></svg>{t('Progress')}</li>
        {c.mean !== null && <li className="flex items-center gap-1.5"><svg width="18" height="6"><line x1="1" x2="17" y1="3" y2="3" className="stroke-chart-base" strokeWidth="2" strokeDasharray="1 4" strokeLinecap="round" /></svg>{t('Average')}</li>}
        {c.target.length > 0 && <li className="flex items-center gap-1.5"><svg width="18" height="6"><line x1="1" x2="17" y1="3" y2="3" className="stroke-(--ot-border-input)" strokeWidth="2" strokeDasharray="4 3" strokeLinecap="round" /></svg>{c.level ? t('Target') : t('On pace')}</li>}
      </ul>}
      <div className="flex gap-2">
        {/* Y ticks in text tokens; the top one carries the unit. */}
        <div className="relative w-12 shrink-0 text-end text-hint tabular-nums text-muted" aria-hidden="true" data-goal-y>
          {c.ticks.map((v, i) => (
            <span key={v} className="absolute inset-e-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${y(v)}%` }}>
              {c.unit === DURATION_UNIT || i === c.ticks.length - 1 ? chartValue(c, v, true) : c.percent ? num(v) : num(v, true)}
            </span>
          ))}
        </div>
        <div ref={box} className="relative h-44 min-w-0 flex-1 touch-pan-y sm:h-52"
          onPointerMove={nearest} onPointerDown={nearest} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActive(null) }}>
          <svg role="img" aria-label={summary} viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" data-goal-svg>
            <defs>
              <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--ot-chart-base)" stopOpacity="0.18" />
                <stop offset="1" stopColor="var(--ot-chart-base)" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {/* A stat's bands: every other one a faint stripe (stats D4). */}
            {c.bands && [0, ...c.bands, 100].slice(0, -1).map((lo, i) => i % 2 === 1 && (
              <rect key={`band${lo}`} x="0" width="100" y={y(c.bands![i] ?? 100)} height={y(lo) - y(c.bands![i] ?? 100)} className="fill-(--ot-border-soft)" fillOpacity="0.5" data-goal-band={i} />
            ))}
            {c.ticks.map((v) => <line key={v} x1="0" x2="100" y1={y(v)} y2={y(v)} className="stroke-(--ot-border-soft)" strokeWidth="1" vectorEffect="non-scaling-stroke" data-goal-grid />)}
            {todayX !== null && <line x1={todayX} x2={todayX} y1="0" y2="100" className="stroke-(--ot-border)" strokeWidth="1" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" data-goal-today />}
            {n > 1 && !c.bands && <path d={`${progressPath} L${x(last.date)},100 L${x(first.date)},100 Z`} fill={`url(#${gradient})`} data-goal-area />}
            {c.target.length > 0 && <polyline points={line(c.target)} fill="none" className="stroke-(--ot-border-input)" strokeWidth="2" strokeDasharray="6 5" strokeLinecap="round" vectorEffect="non-scaling-stroke" data-goal-target />}
            {c.mean !== null && !c.buckets && <line x1="0" x2="100" y1={y(c.mean)} y2={y(c.mean)} className="stroke-chart-base" strokeWidth="2" strokeDasharray="1 4" strokeLinecap="round" vectorEffect="non-scaling-stroke" data-goal-mean />}
            {n > 1 && <path d={progressPath} fill="none" className="stroke-chart-base" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" data-goal-actual />}
          </svg>
          {/* Markers as HTML so they stay round at any width. */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            {c.buckets?.map((p, i) => (
              <span key={`b${i}`} className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-chart-base bg-surface"
                style={{ /* physical: time axis, left to right in the dir=ltr box */ left: `${x(p.date)}%`, top: `${y(p.value)}%` }} data-goal-bucket={p.date} />
            ))}
            {activeX !== null && <span className="absolute inset-y-0 w-px -translate-x-1/2 bg-(--ot-border-input)" style={{ /* physical: time axis, left to right in the dir=ltr box */ left: `${activeX}%` }} />}
            {todayX !== null && paceY !== null && (
              <span className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-(--ot-border-input) bg-surface" style={{ /* physical: time axis, left to right in the dir=ltr box */ left: `${todayX}%`, top: `${paceY}%` }} data-goal-pace-dot />
            )}
            {target && targetY !== null && (
              <span className={`absolute ${labelLeftOfToday ? '' : 'inset-e-0 '}whitespace-nowrap rounded-chip bg-surface/85 px-1.5 text-hint font-medium tabular-nums text-default ${targetY < 14 ? 'translate-y-1' : '-translate-y-[calc(100%+4px)]'}`}
                style={labelLeftOfToday ? { /* physical: time axis, left to right in the dir=ltr box */ top: `${targetY}%`, right: `calc(${100 - todayX}% + 6px)` } : { top: `${targetY}%` }} data-goal-target-label>{target}</span>
            )}
          </div>
          <div className="absolute inset-0" role="group" aria-label={t('Progress over time')} onKeyDown={move} data-goal-axis={`${c.start}/${c.end}`}>
            {c.actual.map((p, i) => {
              const on = active === i
              const shown = dotsAll || i === n - 1 || on || gapBefore(i) || gapBefore(i + 1)
              return (
                <button key={`${p.date}-${i}`} type="button" ref={(el) => { if (el) points.current.set(i, el); else points.current.delete(i) }}
                  tabIndex={i === cursor ? 0 : -1} aria-label={tip(i)}
                  onFocus={() => { setCursor(i); setActive(i) }} onClick={() => { setCursor(i); setActive(i) }} onBlur={() => setActive(null)}
                  className="touch-target absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus"
                  style={{ /* physical: time axis, left to right in the dir=ltr box */ left: `${x(p.date)}%`, top: `${y(p.value)}%` }} data-goal-point={i} data-goal-date={p.date}>
                  {shown && <span className={`block rounded-full bg-chart-base ring-2 ring-(--ot-surface) ${on || i === n - 1 ? 'size-2.5' : 'size-1.5'}`} />}
                </button>
              )
            })}
          </div>
          {active !== null && c.actual[active] && (
            <div aria-hidden="true" data-goal-tooltip
              // physical: the tooltip is anchored on a time-axis x, in the dir=ltr box
              className={`pointer-events-none absolute z-raised whitespace-nowrap rounded-control bg-raised px-2 py-1 text-meta tabular-nums text-default shadow-2 ${activeX! < 18 ? '' : activeX! > 82 ? '-translate-x-full' : '-translate-x-1/2'}`}
              style={{ /* physical: time axis, left to right in the dir=ltr box */ left: `${activeX}%`, top: `calc(${y(c.actual[active].value)}% - 2.25rem)` }}>
              {tip(active)}
            </div>
          )}
        </div>
      </div>
      <div className="ms-14 mt-1.5 flex h-4 text-hint text-muted" aria-hidden="true" data-goal-x>
        <div className="relative min-w-0 flex-1">
          <span className="absolute inset-s-0 whitespace-nowrap">{formatShort(c.start)}</span>
          {todayX !== null && todayX > 14 && todayX < 70 && <span className="absolute -translate-x-1/2 whitespace-nowrap font-medium text-default" style={{ /* physical: time axis, left to right in the dir=ltr box */ left: `${todayX}%` }}>{t('Today')}</span>}
          <span className="absolute inset-e-0 whitespace-nowrap">{formatShort(c.end)}</span>
        </div>
      </div>
      {!c.bands && <p className="mt-3 text-meta tabular-nums text-default" data-goal-status={c.status.state}>{status}</p>}
    </div>
  )
}
