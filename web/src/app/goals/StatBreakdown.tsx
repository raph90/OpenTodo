// What moved a stat over a calendar day, week or month (fork changes
// stat-breakdown-periods, stat-breakdown-days): one row per source with its points,
// then the drift and the change, stepping back and forth between periods. A week
// reads day by day; a month week by week, each week folding open to its days.
import { useMemo, useState, type ReactNode } from 'react'
import { useHabitTallies } from '../../lib/localData'
import { addDaysISO } from '../../lib/dateParts'
import { activityBreakdown } from '../../lib/activityBreakdown'
import { amountText, isListedActivity } from '../../lib/activities'
import { effectiveTallies, linkedSource } from '../../lib/linkedActivities'
import { formatDate, formatInstant, formatShort, monthName } from '../../lib/dates'
import { currentLocale, t } from '../../lib/i18n'
import { periodOf, rangeBreakdown, stepPeriod, type PeriodBreakdown, type PeriodRange, type PeriodUnit } from '../../lib/statPeriod'
import type { Effect, HabitTally, Task } from '../../lib/types'
import { apportion } from '../../lib/apportion'
import { Button, Icon, SegmentedControl } from '../../ui'
import { LogDialog } from '../habits/activities/LogDialog'
import { sourceAction } from './breakdownSource'
import { sourceName, triggerName, type EffectSources } from './StatEffectsEditor'
import { measureInfo } from './StatMeasure'
import type { StatView } from './useStatsModel'

// To tenths (stat-no-other): every action keeps its own row, however small, and the rows add up.
const tenth = (n: number) => Math.round(n * 10) / 10
const signed = (n: number) => new Intl.NumberFormat(currentLocale(), { signDisplay: 'exceptZero', maximumFractionDigits: 1 }).format(tenth(n)).replace('-', '−')
const tone = (n: number) => (tenth(n) > 0 ? 'text-success' : tenth(n) < 0 ? 'text-danger' : 'text-muted')
const partKey = (p: PeriodBreakdown['parts'][number]) => `${p.kind}:${p.source}:${p.stat}:${p.trigger ?? ''}`

/**
 * What each row shows: the parts and the drift to tenths, adding up to the change to tenths
 * (apportion). `days` lists the parts day by day (a week or month); the drift is the whole period's.
 */
function shownValues(b: PeriodBreakdown, days: readonly [string, PeriodBreakdown][] = []): Map<string, number> {
  const keys: string[] = []
  const values: number[] = []
  if (days.length) for (const [d, x] of days) for (const p of x.parts) { keys.push(`${d}|${partKey(p)}`); values.push(p.points) }
  else for (const p of b.parts) { keys.push(partKey(p)); values.push(p.points) }
  keys.push('drift')
  values.push(b.drift)
  const shown = apportion(values, tenth(b.change))
  return new Map(keys.map((k, i) => [k, shown[i]]))
}

function periodName(unit: PeriodUnit, range: PeriodRange, today: string): string {
  const current = range.start <= today && today <= range.end
  if (unit === 'day') return current ? t('Today') : formatShort(range.start)
  if (unit === 'week') return current ? t('This week') : t('Week of {date}', { date: formatShort(range.start) })
  return current ? t('This month') : monthName(range.start, 'long', range.start.slice(0, 4) !== today.slice(0, 4))
}

type Part = PeriodBreakdown['parts'][number]
type Namer = (p: Part) => { source: string; outcome: string; member?: string }

/** An activity's logs on a day, newest first, and opening one to edit it (stat-breakdown-logs). */
interface Logs { on: (activity: string, date: string) => HabitTally[]; unit: (activity: string) => string; edit: (entry: HabitTally) => void; listed: (activity: string) => boolean }

/** Whether a period had an action to list, however small (stat-no-other). */
function acted(b: PeriodBreakdown): boolean {
  return b.parts.some((p) => p.points)
}

/** Whether a period shows anything: a part, fading or a change. */
function moved(b: PeriodBreakdown): boolean {
  return acted(b) || !!tenth(b.drift) || !!tenth(b.change)
}

/** The period a stat's page shows (stat-page-periods): its unit and range, chosen once for the chart, breakdown and members. */
export interface StatPeriod {
  unit: PeriodUnit
  range: PeriodRange
  setUnit: (u: PeriodUnit) => void
  setRange: (r: PeriodRange) => void
}

/**
 * The page's period: a week to start, the current one unless nothing at all moved in
 * it, then the week of the latest points.
 */
export function useStatPeriod(view: StatView, stats: readonly StatView[], effects: readonly Effect[], today: string): StatPeriod {
  const [unit, setUnitRaw] = useState<PeriodUnit>('week')
  const [range, setRange] = useState(() => {
    const now = periodOf('week', today)
    const views = new Map(stats.map((v) => [v.stat.id, v]))
    const byEffect = new Map(effects.map((e) => [e.id, e]))
    if (moved(rangeBreakdown(view, views, byEffect, now, today))) return now
    const latest = [...view.parts.keys()].filter((d) => d < now.start).sort().at(-1)
    return latest ? periodOf('week', latest) : now
  })
  const setUnit = (u: PeriodUnit) => { setUnitRaw(u); setRange(periodOf(u, range.end < today ? range.end : today)) }
  return { unit, range, setUnit, setRange }
}

/** Day, Week or Month, and the steps back and forth between periods. */
export function StatPeriodControl({ period, first, today }: { period: StatPeriod; first: string; today: string }) {
  const { unit, range, setUnit, setRange } = period
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2" data-stat-period={unit}>
      <div className="me-auto flex items-center gap-1" data-period-step>
        <Button size="sm" variant="ghost" icon="chevron-left" aria-label={t('Previous')} disabled={range.start <= first}
          onClick={() => setRange(stepPeriod(unit, range, -1))} data-period-prev />
        <span className="min-w-24 text-center text-body font-medium text-default" data-period-name>{periodName(unit, range, today)}</span>
        <Button size="sm" variant="ghost" icon="chevron-right" aria-label={t('Next')} disabled={range.end >= today}
          onClick={() => setRange(stepPeriod(unit, range, 1))} data-period-next />
      </div>
      <SegmentedControl label={t('Period')} value={unit} onChange={setUnit}
        options={[{ id: 'day', label: t('Day') }, { id: 'week', label: t('Week') }, { id: 'month', label: t('Month') }]} />
    </div>
  )
}

export function StatBreakdown({ view, stats, effects, sources, today, period, heading = true }: {
  view: StatView
  stats: readonly StatView[]
  /** Every effect: a part names its source even after its effect is removed. */
  effects: readonly Effect[]
  sources: EffectSources
  today: string
  period: StatPeriod
  /** False inside a composite's unfolded member: the card alone, named for its stat (stat-parts-unfold). */
  heading?: boolean
}) {
  const { unit, range } = period
  const views = useMemo(() => new Map(stats.map((v) => [v.stat.id, v])), [stats])
  const byEffect = useMemo(() => new Map(effects.map((e) => [e.id, e])), [effects])
  // Each range is worked out once per render: the month view asks for the same days and weeks
  // several times (open week, which weeks show, their rows, the footer).
  const cache = new Map<string, PeriodBreakdown>()
  const of = (r: PeriodRange) => {
    const key = `${r.start}/${r.end}`
    let b = cache.get(key)
    if (!b) cache.set(key, (b = rangeBreakdown(view, views, byEffect, r, today)))
    return b
  }
  const b = of(range)
  const tallies = useHabitTallies()
  const [editing, setEditing] = useState<{ activity: Task; entry: HabitTally } | null>(null)
  const logs: Logs = useMemo(() => {
    const byKey = new Map<string, HabitTally[]>()
    // The entries the stat counts: linked activities' shares included, superseded revisions left out.
    for (const row of effectiveTallies(sources.tasks, effects, tallies)) {
      if (!row.date || row.deleted_at || !(row.count > 0)) continue
      const key = `${row.series_id}|${row.date}`
      const list = byKey.get(key)
      if (list) list.push(row)
      else byKey.set(key, [row])
    }
    for (const list of byKey.values()) list.sort((x, y) => y.created_at - x.created_at || y.id.localeCompare(x.id))
    const activity = (id: string) => sources.tasks.find((x) => x.id === id)
    return {
      on: (id, date) => byKey.get(`${id}|${date}`) ?? [],
      unit: (id) => activity(id)?.habit_unit ?? '',
      // A linked share is edited as the log it comes from, on that log's activity.
      edit: (row) => { const entry = linkedSource(row) ?? row; const a = activity(entry.series_id); if (a) setEditing({ activity: a, entry }) },
      // A one-off has no page of its own (the Activities list leaves it out).
      listed: (id) => { const a = activity(id); return !!a && isListedActivity(a) },
    }
  }, [tallies, sources.tasks, effects])
  const name: Namer = (p) => ({
    source: p.kind === 'measure' ? measureInfo(p.source, sources)?.title ?? t('Deleted') : sourceName({ source_kind: p.kind, source_id: p.source }, sources),
    // A habit's, label's or project's points say what earned them: done, tiny, failed, late.
    outcome: p.trigger ? triggerName(p.trigger) : '',
    member: p.stat !== view.stat.id ? sources.stats?.find((s) => s.id === p.stat)?.title : undefined,
  })
  // Days newest first, up to today; a month's weeks newest first, cut to the month.
  const end = range.end < today ? range.end : today
  const days = (r: PeriodRange) => {
    const out: string[] = []
    for (let d = r.end < end ? r.end : end; d >= r.start; d = addDaysISO(d, -1)) out.push(d)
    return out
  }
  const weeks = () => {
    const out: PeriodRange[] = []
    for (let w = periodOf('week', end); w.end >= range.start; w = stepPeriod('week', w, -1)) {
      out.push({ start: w.start < range.start ? range.start : w.start, end: w.end > range.end ? range.end : w.end })
    }
    return out
  }
  // Every row of the period to tenths, day by day, with the period's Fading: they add up to its change.
  const values = unit === 'day' ? shownValues(b) : shownValues(b, days(range).map((d) => [d, of({ start: d, end: d })]))
  const day = (d: string) => <DayGroup key={d} date={d} today={today} b={of({ start: d, end: d })} name={name} logs={logs} value={(p) => values.get(`${d}|${partKey(p)}`) ?? 0} />
  // A week folded: the sum of the rows it opens to.
  const shown = (r: PeriodRange) => tenth(days(r).reduce((n, d) => n + of({ start: d, end: d }).parts.reduce((m, p) => m + (values.get(`${d}|${partKey(p)}`) ?? 0), 0), 0))

  const card = (
      <div className="surface-card p-2 sm:p-3" {...(heading ? {} : { role: 'group', 'aria-label': t('Breakdown of {name}', { name: view.stat.title }), 'data-member-breakdown': view.stat.id })}>
        {view.stat.activity_id ? <>
          <ActivityReadingRows view={view} end={end} today={today} logs={logs}
            name={sourceName({ source_kind: 'activity', source_id: view.stat.activity_id }, sources)} />
          {moved(b) && <ul><ChangeRow b={b} /></ul>}
        </> : unit === 'day' ? <Parts b={b} name={name} date={range.start} logs={logs} value={(p) => values.get(partKey(p)) ?? 0} drift={values.get('drift')} total /> : (
          <>
            {unit === 'week' ? days(range).map(day) : (() => {
              // The latest week with an action opens, not merely the latest week.
              const list = weeks()
              const open = list.find((w) => days(w).some((d) => acted(of({ start: d, end: d }))))?.start
              // A week shows when it moved or any of its days has a row, even if they cancel out.
              return list.filter((w) => moved(of(w)) || days(w).some((d) => acted(of({ start: d, end: d }))))
                .map((w) => <WeekGroup key={w.start} range={w} today={today} value={shown(w)} openAtFirst={w.start === open}>{days(w).map(day)}</WeekGroup>)
            })()}
            <ul className="divide-y divide-soft text-body">
              <FadingRow value={values.get('drift') ?? 0} />
              <ChangeRow b={b} />
            </ul>
          </>
        )}
      </div>
  )
  const dialog = editing && <LogDialog activity={editing.activity} mode={{ kind: 'entry', entry: editing.entry }} today={today} onClose={() => setEditing(null)} />
  // The reading column holds with or without the heading.
  if (!heading) return <div className="max-w-2xl">{card}{dialog}</div>
  return (
    <section className="mb-6 max-w-2xl" aria-labelledby="stat-breakdown" data-stat-period-breakdown={unit}>
      <h2 id="stat-breakdown" className="mb-2 text-meta font-medium text-muted">{t('Breakdown')}</h2>
      {card}
      {dialog}
    </section>
  )
}

/**
 * A period's rows: each source by size, Fading, and with `total` the change (when it adds to more than one line).
 * `value` is what a part shows and `drift` what Fading shows, to tenths, so the rows add up to the change.
 */
function Parts({ b, name, value, drift, total = false, date, logs }: { b: PeriodBreakdown; name: Namer; value: (p: Part) => number; drift?: number; total?: boolean; date?: string; logs?: Logs }) {
  // Every action keeps its row, even one whose share rounds to nothing.
  const rows = b.parts.filter((p) => p.points).map((p) => ({ key: partKey(p), kind: p.kind, id: p.source, count: p.count, points: value(p), raw: p.points, ...name(p) }))
    .sort((x, y) => Math.abs(y.raw) - Math.abs(x.raw))
  // A total that repeats the one line above it says nothing.
  const lines = rows.length + (drift ? 1 : 0)
  return (
    <ul className="divide-y divide-soft text-body">
      {rows.map((r) => <PartRow key={r.key} row={r} date={date} logs={logs} />)}
      {drift !== undefined && <FadingRow value={drift} />}
      {total && lines !== 1 && <ChangeRow b={b} />}
    </ul>
  )
}

interface Row { key: string; kind: string; id: string; count: number; points: number; source: string; outcome: string; member?: string }

/**
 * One source's row (stat-breakdown-logs): the name opens the source's page; an activity's
 * row on a day unfolds to that day's logs instead, each opening to edit it, then the activity.
 */
function PartRow({ row: r, date, logs }: { row: Row; date?: string; logs?: Logs }) {
  const [open, setOpen] = useState(false)
  const entries = r.kind === 'activity' && date && logs ? logs.on(r.id, date) : []
  const go = r.kind === 'activity' && logs && !logs.listed(r.id) ? null : sourceAction(r.kind, r.id)
  const label = (
    <span className="min-w-0 flex-1 truncate text-default">
      {r.source}{r.outcome && <span className="text-muted" data-period-outcome> {r.outcome}</span>}{r.count > 1 && <span className="text-muted"> ×{r.count}</span>}
      {r.member && <span className="text-muted"> · {r.member}</span>}
    </span>
  )
  const points = <span className={`shrink-0 tabular-nums ${tone(r.points)}`}>{signed(r.points)}</span>
  const rowClass = 'flex min-h-10 w-full items-center gap-3 rounded-control px-2 text-start hover:bg-hover'
  if (entries.length && logs) return (
    <li data-period-part={r.key}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={rowClass} data-period-part-toggle>
        <Icon name={open ? 'chevron-down' : 'chevron-right'} size="sm" className="shrink-0 text-muted" />
        {label}{points}
      </button>
      {open && <LogList entries={entries} logs={logs} activity={r.id} go={go} name={r.source} />}
    </li>
  )
  if (go) return (
    <li data-period-part={r.key}>
      <button type="button" onClick={go} className={rowClass} data-period-source>{label}{points}</button>
    </li>
  )
  return <li className="flex min-h-10 items-center gap-3 px-2" data-period-part={r.key}>{label}{points}</li>
}

/** A day's logs of one activity, each opening to edit it, then the activity's page. */
function LogList({ entries, logs, activity, go, name }: { entries: readonly HabitTally[]; logs: Logs; activity: string; go: (() => void) | null; name: string }) {
  return (
    <ul className="pb-1 ps-7" data-period-logs>
      {entries.map((e) => {
        // A linked share reads its time and note from the log it comes from; its amount is its own.
        const from = linkedSource(e) ?? e
        return (
          <li key={e.id}>
            <button type="button" onClick={() => logs.edit(e)} data-period-log={e.id}
              className="flex min-h-10 w-full items-center gap-3 rounded-control px-2 py-1 text-start text-meta hover:bg-hover">
              <span className="w-16 shrink-0 tabular-nums text-muted">{from.device.includes(':log:') && from.created_at ? formatInstant(from.created_at, 'time') : t('Earlier log')}</span>
              <span className="min-w-0 flex-1">
                <span className="tabular-nums text-default">{amountText(e.count, logs.unit(activity), currentLocale())}</span>
                {from.note && <span className="block whitespace-pre-wrap wrap-anywhere text-muted">{from.note}</span>}
              </span>
              <Icon name="pencil" size="sm" className="shrink-0 text-muted" />
            </button>
          </li>
        )
      })}
      {go && <li><Button variant="ghost" size="sm" onClick={go} data-period-open-source>{t('Open {name}', { name })}</Button></li>}
    </ul>
  )
}

/** A measured activity stat's day: it unfolds to that day's logs, as a source's row does. */
function ReadingDay({ date, today, included, amount, logs, activity, name }: { date: string; today: string; included: boolean; amount: string; logs: Logs; activity: string; name: string }) {
  const [open, setOpen] = useState(false)
  const entries = logs.on(activity, date)
  const content = <>
    <time dateTime={date} className="me-auto">{date === today ? t('Today') : formatShort(date)}</time>
    {!included && <span className="text-meta text-muted">{t('Not counted')}</span>}
    <span className="tabular-nums">{amount}</span>
  </>
  if (!entries.length) return <li data-reading-date={date} className="flex flex-wrap items-center gap-2 px-2 py-2">{content}</li>
  const go = logs.listed(activity) ? sourceAction('activity', activity) : null
  return (
    <li data-reading-date={date}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} data-period-part-toggle
        className="flex w-full flex-wrap items-center gap-2 rounded-control px-2 py-2 text-start hover:bg-hover">
        <Icon name={open ? 'chevron-down' : 'chevron-right'} size="sm" className="shrink-0 text-muted" />
        {content}
      </button>
      {open && <LogList entries={entries} logs={logs} activity={activity} go={go} name={name} />}
    </li>
  )
}

function ActivityReadingRows({ view, end, today, logs, name }: { view: StatView; end: string; today: string; logs: Logs; name: string }) {
  const data = activityBreakdown(view, end, today)
  if (!data) return <p>{t('No reading')}</p>
  const { rows, unit, span, count, sum, weekly, rate, score } = data
  const amount = (n: number) => amountText(n, unit, currentLocale())
  return <>
    <div className="flex flex-wrap justify-between gap-2 px-2 py-2 text-body tabular-nums">
      <span>{t('{included} of {total} days counted', { included: count, total: span })}</span>
      <span>{score === null ? t('No reading') : t('Score: {score}', { score: Math.round(score) })}</span>
    </div>
    {rate !== null && <p className="px-2 pb-2 text-body tabular-nums">
      {amount(sum)} ÷ {count}{weekly && ' × 7'} = {weekly ? t('{rate} per week', { rate: amount(rate) }) : t('{rate} per day', { rate: amount(rate) })}
    </p>}
    <ul className="divide-y divide-soft text-body">
      {rows.map(({ date, included, amount: value }) => (
        <ReadingDay key={date} date={date} today={today} included={included} amount={amount(value)} logs={logs} activity={view.stat.activity_id!} name={name} />
      ))}
    </ul>
  </>
}

/** Fading: the period's drift, as shown beside the rows above it. */
function FadingRow({ value: n }: { value: number }) {
  if (tenth(n) === 0) return null
  return (
    <li className="flex min-h-10 items-center gap-3 px-2 text-muted" data-period-drift>
      <span className="min-w-0 flex-1">{t('Fading')}</span>
      <span className="shrink-0 tabular-nums">{signed(n)}</span>
    </li>
  )
}

function ChangeRow({ b }: { b: PeriodBreakdown }) {
  return (
    <li className="flex min-h-10 items-center gap-3 px-2 font-medium" data-period-change>
      <span className="min-w-0 flex-1 text-default">{moved(b) ? t('Change') : t('No change')}</span>
      {tenth(b.change) !== 0 && <span className={`shrink-0 tabular-nums ${tone(b.change)}`}>{signed(b.change)}</span>}
    </li>
  )
}

/** One day of a week or month: its name, then what moved it; fading is the period's, below. A day with no action is left out. */
function DayGroup({ date, today, b, name, value, logs }: { date: string; today: string; b: PeriodBreakdown; name: Namer; value: (p: Part) => number; logs: Logs }) {
  if (!acted(b)) return null
  const title = date === today ? t('Today') : date === addDaysISO(today, -1) ? t('Yesterday') : formatDate(date, 'long')
  return (
    <section className="mt-2 border-b border-soft pb-1" aria-label={title} data-period-day={date}>
      <h3 className="flex min-h-8 items-center gap-3 px-2 text-meta font-medium text-muted">
        <span className="min-w-0 flex-1">{title}</span>
      </h3>
      <Parts b={b} name={name} value={value} date={date} logs={logs} />
    </section>
  )
}

/**
 * One week of a month, folded to its name and the sum of the rows it opens to (stat-week-sum): its
 * drift is in the period's Fading, so the weeks and Fading add up to the change. The latest opens at first.
 */
function WeekGroup({ range, today, value, openAtFirst, children }: { range: PeriodRange; today: string; value: number; openAtFirst: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(openAtFirst)
  const current = range.start <= today && today <= range.end
  const title = current ? t('This week') : t('Week of {date}', { date: formatShort(range.start) })
  return (
    <section className="border-b border-soft" data-period-week={range.start}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} data-period-week-toggle
        className="flex min-h-10 w-full items-center gap-2 rounded-control px-2 text-start text-body font-medium text-default hover:bg-hover">
        <Icon name={open ? 'chevron-down' : 'chevron-right'} size="sm" className="text-muted" />
        <span className="min-w-0 flex-1">{title}</span>
        {value !== 0 && <span className={`shrink-0 tabular-nums ${tone(value)}`}>{signed(value)}</span>}
      </button>
      {open && <div className="pb-2 ps-4">{children}</div>}
    </section>
  )
}
