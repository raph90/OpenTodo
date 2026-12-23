// The Measures tab of the Goals space (OpenSpec change measures, D6): one list of
// the numbers the owner tracks, each with its value, its change over the period
// (green when it moves the better way) and a sparkline; habit numbers a goal reads
// under "From habits". A row opens the measure's page.
import { Sparkline } from '../Sparkline'
import { addDaysISO } from '../../lib/dates'
import { categoryGroups, sortByName } from '../../lib/categoryGroups'
import { useLabels, useTrackerSections } from '../../lib/localData'
import { sectionGroups } from '../../lib/trackerSections'
import { AddTrackerSection, TrackerSectionHeader } from '../TrackerSections'
import { categoryOptions, useGrouping } from '../CategoryMenu'
import { createStoredValue } from '../../lib/deviceStorage'
import { currentLocale, t } from '../../lib/i18n'
import { openHelp } from '../../lib/helpRequest'
import { formatMeasure, isHabitNumber, measureChange, measureReadings, measureSpark, measureValueAt, shownAs } from '../../lib/measures'
import { habitNumberMeasure, habitNumberSeries, parseHabitRef } from '../../lib/habitNumbers'
import type { Goal, GoalMetricEntry, Measure, Task } from '../../lib/types'
import type { HabitOptions } from '../../lib/habits'
import { Button, EmptyState, Icon, ListGroupHeader } from '../../ui'
import { navigate } from '../router'

export const MEASURE_PERIODS = [1, 4, 12] as const
export type MeasurePeriod = typeof MEASURE_PERIODS[number]
/** The Goals space's period, shared by Measures and Stats and remembered on the device (measures D6, stats D4). */
export const storedPeriod = createStoredValue<MeasurePeriod>('ot.measures.period', {
  parse: (raw) => (MEASURE_PERIODS.find((w) => String(w) === raw) ?? 4),
  serialize: (v) => String(v),
})

export function periodName(weeks: number): string {
  return weeks === 1 ? t('1 week') : t('{n} weeks', { n: weeks })
}

interface RowData {
  id: string
  labels?: string[]
  title: string
  measure: Pick<Measure, 'kind' | 'direction' | 'unit' | 'format' | 'places'>
  readings: GoalMetricEntry[]
  icon?: string | null
}

function MeasureRow({ row, today, weeks }: { row: RowData; today: string; weeks: number }) {
  const locale = currentLocale()
  const { measure: m, readings } = row
  const now = measureValueAt(m.kind, readings, today)
  const value = now === null ? null : formatMeasure(m, now, locale)
  const change = measureChange(m, readings, today, weeks, addDaysISO)
  const changeText = change.delta === null || change.delta === 0 ? null
    : `${change.delta > 0 ? '+' : '−'}${formatMeasure(m, Math.abs(change.delta), locale)}`
  const open = () => navigate({ view: 'goals', tab: 'measures', measure: row.id })
  return (
    <li data-measure-row={row.id}>
      <button type="button" onClick={open} className="surface-card flex w-full items-center gap-3 px-4 py-3 text-start transition-colors hover:bg-hover">
        {/* On a phone the change sits under the name, so the name keeps its room. */}
        <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-3">
          <span className="min-w-0 truncate text-body font-medium text-default sm:flex-1">{row.title}</span>
          {changeText && (
            <span className={`shrink-0 text-meta tabular-nums ${change.better ? 'text-success' : 'text-danger'}`} data-measure-change={change.better ? 'better' : 'worse'}>
              {changeText}<span className="sr-only">{' '}{t('over {period}', { period: periodName(weeks) })}</span>
            </span>
          )}
        </span>
        <Sparkline values={measureSpark(m.kind, readings, today, weeks, addDaysISO)} />
        <span className="w-20 shrink-0 text-end text-body font-medium tabular-nums text-strong sm:w-24" data-measure-value>{value ?? '–'}</span>
        <Icon name="chevron-right" size="sm" className="shrink-0 text-faint rtl:-scale-x-100" />
      </button>
    </li>
  )
}

export function MeasuresTab({ measures, goals, entries, tasks, habitOpts, today, weeks, onNew }: {
  measures: readonly Measure[]
  goals: readonly Goal[]
  entries: readonly GoalMetricEntry[]
  tasks: readonly Task[]
  habitOpts: HabitOptions
  today: string
  weeks: number
  onNew: () => void
}) {
  const live = measures.filter((m) => !m.deleted_at).sort((a, b) => a.position - b.position || a.title.localeCompare(b.title))
  const labels = useLabels()
  const grouping = useGrouping('measures')
  const sections = useTrackerSections('measures')
  const order = categoryOptions.measures.order.use()
  const rows: RowData[] = sortByName(live, order).map((m) => ({ id: m.id, labels: m.labels, title: m.title, icon: m.icon, measure: { ...m, ...shownAs(m) }, readings: measureReadings(m.id, goals, entries) }))
  // Habit numbers show only when a goal reads one (D6).
  const habitRows: RowData[] = []
  for (const ref of [...new Set(goals.filter((g) => !g.deleted_at && isHabitNumber(g.metric_measure_id)).map((g) => g.metric_measure_id as string))]) {
    const parsed = parseHabitRef(ref)
    const series = parsed && tasks.find((x) => x.id === parsed.seriesId && !x.deleted_at)
    if (!parsed || !series) continue
    habitRows.push({ id: ref, title: habitNumberTitle(series.title, parsed.number, parsed.weeks), measure: habitNumberMeasure(series, parsed),
      readings: habitNumberSeries(parsed, tasks, today, habitOpts, addDaysISO(today, -7 * weeks)) })
  }

  // Grouped by section, the sections and Add section stay even with no measure in them.
  if (rows.length === 0 && habitRows.length === 0 && grouping !== 'section') {
    return (
      <EmptyState title={t('Track a number over time, such as your weight or savings.')}
        control={(
          <div className="flex gap-2">
            <Button size="sm" variant="primary" onClick={onNew}>{t('New measure')}</Button>
            <Button size="sm" variant="ghost" onClick={(e) => openHelp('measures', e.currentTarget)}>{t('How measures work')}</Button>
          </div>
        )} />
    )
  }
  const list = (items: RowData[]) => <ul className="mb-6 space-y-2">{items.map((r) => <MeasureRow key={r.id} row={r} today={today} weeks={weeks} />)}</ul>
  return (
    <div data-measures-list>
      {grouping === 'section' ? <>
        {sectionGroups(rows.map((r) => ({ ...r, tracker_section_id: live.find((m) => m.id === r.id)?.tracker_section_id ?? null })), sections).map(({ section, items }, i, all) => {
          const title = section?.name ?? t('No section')
          return <section key={section?.id ?? 'none'} aria-label={title}>
            <TrackerSectionHeader section={section} title={title} count={items.length} first={i === 0} last={!!section && all[i + 1]?.section == null} />
            {items.length > 0 && list(items)}
          </section>
        })}
        <AddTrackerSection tab="measures" />
      </> : grouping === 'category' ? categoryGroups(rows, labels).map(({ label, items }) => {
        const title = label?.name ?? t('No label')
        return <section key={label?.id ?? 'none'} aria-label={title}>
          <ListGroupHeader title={title} count={items.length} />
          {list(items)}
        </section>
      }) : rows.length > 0 && list(rows)}
      {habitRows.length > 0 && (
        <section aria-label={t('From habits')}>
          <ListGroupHeader title={t('From habits')} count={habitRows.length} />
          <ul className="space-y-2">{habitRows.map((r) => <MeasureRow key={r.id} row={r} today={today} weeks={weeks} />)}</ul>
        </section>
      )}
    </div>
  )
}

/** "Gym › strength": a habit number's name (spec: Habit numbers). */
export function habitNumberTitle(habit: string, number: string, weeks?: number): string {
  const names: Record<string, string> = { streak: t('streak'), strength: t('strength'), rate: t('kept rate'), amount: t('amount'), value: t('value') }
  // A kept rate or amount names its window: one goal can read 1 week, another 12.
  const window = weeks && (number === 'rate' || number === 'amount') ? `, ${periodName(weeks)}` : ''
  return `${habit} › ${names[number] ?? number}${window}`
}

export { Sparkline }
