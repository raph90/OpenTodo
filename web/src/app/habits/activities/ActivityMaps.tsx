import { useMemo, useRef } from 'react'
import { amountText } from '../../../lib/activities'
import { activityMaps } from '../../../lib/activityMaps'
import { currentDateTime, formatDate, monthName, weekdayName } from '../../../lib/dates'
import { t } from '../../../lib/i18n'
import { ListGroupHeader, type HueName } from '../../../ui'
import { ChartTooltip, Heatmap, useChartGrid, type HeatDay } from '../../review/charts'

const shades = [
  'bg-sunken',
  'bg-[color-mix(in_oklab,var(--hue-solid)_25%,var(--hue-soft))]',
  'bg-[color-mix(in_oklab,var(--hue-solid)_50%,var(--hue-soft))]',
  'bg-[color-mix(in_oklab,var(--hue-solid)_75%,var(--hue-soft))]',
  'bg-hue-solid',
]

export function ActivityMaps({ today, totals, unit, hue }: {
  hue: HueName
  today: string
  totals: ReadonlyMap<string, number>
  unit: string
}) {
  const { weekStart } = currentDateTime()
  const { month, year } = useMemo(() => activityMaps(today, weekStart, totals), [today, weekStart, totals])
  const weekdays = Array.from({ length: 7 }, (_, i) => weekdayName((weekStart + i) % 7, 'short'))
  const months = year.map(week => {
    const first = week.find(d => d?.date.endsWith('-01'))
    return first ? monthName(first.date, 'short') : ''
  })
  const tip = (day: HeatDay) => t('{date}: {amount}', {
    date: formatDate(day.date, 'long'), amount: amountText(day.count, unit),
  })
  const box = useRef<HTMLDivElement>(null)
  const grid = useChartGrid(month.length, 7, (r, c) => {
    const day = month[r]?.[c]
    return day ? tip(day) : null
  })
  return (
    <div className="mb-6 space-y-4" data-hue={hue}>
      <section aria-label={t('Month')}>
        <ListGroupHeader title={monthName(today, 'long', true)} />
        <div ref={box} className="relative max-w-64">
          <div aria-hidden="true" className="mb-1 grid grid-cols-7 gap-1 text-center text-hint text-muted">
            {weekdays.map((label, i) => <span key={i}>{label}</span>)}
          </div>
          <div {...grid.gridProps} role="grid" aria-label={monthName(today, 'long', true)} className="grid grid-cols-7 gap-1">
            {month.map((week, r) => (
              <div key={r} role="row" className="contents">
                {week.map((day, c) => day
                  ? <div key={c} {...grid.cellProps(r, c)} data-day={day.date} data-level={day.level} className={`aspect-square w-full rounded-[3px] focus-visible:outline-2 focus-visible:outline-focus ${shades[day.level]}`} />
                  : <div key={c} role="gridcell" aria-hidden="true" />)}
              </div>
            ))}
          </div>
          <ChartTooltip tip={grid.tooltip} box={box} />
        </div>
      </section>
      <section aria-label={t('Year')}>
        <ListGroupHeader title={t('Year')} />
        <Heatmap weeks={year} levels={shades} rowLabels={weekdays} columnLabels={months}
          tip={tip} summary={t('Daily amounts in the last 53 weeks')} legend={false} />
      </section>
    </div>
  )
}
