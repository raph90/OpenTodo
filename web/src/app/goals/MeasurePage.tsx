// A measure's page (OpenSpec change measures, D6): its value and change, the
// goals that read it, its chart and its history with corrections, and one input
// to record a reading (Add or Set on a counted measure). An automatic measure and
// a habit number are recorded by OpenTodo, so they have no input.
import { amountText, isActivityReading } from '../../lib/activities'
import { useState, type FormEvent } from 'react'
import { addDaysISO, formatShort } from '../../lib/dates'
import { measureChart } from '../../lib/goalChart'
import { DURATION_UNIT } from '../../lib/goals'
import { habitNumberMeasure, habitNumberSeries, parseHabitRef } from '../../lib/habitNumbers'
import { currentLocale, t } from '../../lib/i18n'
import { correctReading, deleteMeasure, deleteReading, recordReading } from '../../lib/measureActions'
import { formatMeasure, measureChange, measureReadings, measureValueAt, parseMeasure, runningValues, shownAs } from '../../lib/measures'
import type { GoalMetricEntry, Measure } from '../../lib/types'
import { Button, EmptyState, ErrorText, Input, MenuItem, PageBody, PageHeader } from '../../ui'
import { PinToTodayItem } from '../today/TodayPins'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { navigate } from '../router'
import { useToday } from '../useViews'
import { GoalChart } from './GoalChart'
import { GoalTitle } from './GoalTitle'
import { MeasureForm, sourceName } from './MeasureForm'
import { habitNumberTitle, periodName } from './MeasuresTab'
import { useGoalsModel } from './useGoalsModel'

type Shown = Pick<Measure, 'kind' | 'direction' | 'unit' | 'format' | 'places'>

const CHART_DAYS = 90


/** The hint a value field shows: its unit, or how to write it. */
function placeholder(m: Shown): string {
  if (m.format === 'duration') return t('7h 20m')
  if (m.format === 'percent') return '%'
  return m.unit || t('Value')
}

function RecordForm({ measure, m, today }: { measure: Measure; m: Shown; today: string }) {
  const [date, setDate] = useState(today)
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string>()
  const counted = measure.kind === 'counted'
  const submit = (set: boolean) => (e?: FormEvent) => {
    e?.preventDefault()
    const value = parseMeasure(m, text, currentLocale())
    if (value === null) return setError(t('Not a number'))
    // An amount of nothing records nothing; Set to zero is a value (spec: Recording readings).
    if (counted && !set && value === 0) return setError(t('Enter an amount other than zero'))
    if (!date || date > today) return setError(t('Choose today or an earlier day'))
    act((async () => {
      await recordReading(measure.id, date, value, note.trim(), counted && set)
      setText('')
      setNote('')
      setDate(today)
      setError(undefined)
    })())
  }
  return (
    <form onSubmit={submit(!counted)} className="flex flex-wrap items-center gap-2" data-measure-record>
      <Input type="date" aria-label={t('Date')} required max={today} value={date} onChange={(e) => setDate(e.target.value)} className="w-40" />
      <Input aria-label={counted ? t('Amount') : t('Value')} required value={text} onChange={(e) => { setText(e.target.value); setError(undefined) }}
        placeholder={placeholder(m)} className="w-32" aria-invalid={!!error || undefined} data-measure-value-input />
      <Input aria-label={t('Note (optional)')} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Note (optional)')} className="min-w-0 flex-auto basis-40" />
      {counted ? (
        <>
          <Button type="submit" size="sm" variant="primary" data-measure-add>{t('Add')}</Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => submit(true)()} data-measure-set>{t('Set')}</Button>
        </>
      ) : <Button type="submit" size="sm" variant="primary" data-measure-record-button>{t('Record')}</Button>}
      {error && <ErrorText className="basis-full" data-measure-error>{error}</ErrorText>}
    </form>
  )
}

/** How a reading shows in the history: a counted measure's amounts signed, its set values as "= £3,000". */
function readingText(m: Shown, r: GoalMetricEntry): string {
  const locale = currentLocale()
  if (m.kind !== 'counted') return formatMeasure(m, r.value, locale)
  if (r.mode === 'set') return `= ${formatMeasure(m, r.value, locale)}`
  return `${r.value < 0 ? '−' : '+'}${formatMeasure(m, Math.abs(r.value), locale)}`
}

function EditReading({ m, reading: live, today, close }: { m: Shown; reading: GoalMetricEntry; today: string; close: () => void }) {
  // The reading as editing began: a correction synced from another device meanwhile
  // is not written back over by the fields left untouched (PR #78 review).
  const [reading] = useState(live)
  const [date, setDate] = useState(reading.date ?? today)
  const shown = formatMeasure(m, reading.value, currentLocale())
  const [text, setText] = useState(shown)
  const [note, setNote] = useState(reading.note ?? '')
  const [error, setError] = useState<string>()
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => {
      e.preventDefault()
      // An untouched value keeps every stored digit: the field shows it to the measure's places.
      const value = text === shown ? reading.value : parseMeasure(m, text, currentLocale())
      if (value === null) return setError(t('Not a number'))
      if (!date || date > today) return setError(t('Choose today or an earlier day'))
      act(correctReading(reading, date, value, note).then((undo) => {
        if (undo) showUndoToast(t('Corrected the reading'), undo)
        close()
      }))
    }}>
      <Input autoFocus type="date" aria-label={t('Date')} required max={today} value={date} onChange={(e) => setDate(e.target.value)} className="w-40" />
      <Input aria-label={t('Value')} required value={text} onChange={(e) => { setText(e.target.value); setError(undefined) }} className="w-32" aria-invalid={!!error || undefined} />
      <Input aria-label={t('Note (optional)')} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Note (optional)')} className="min-w-0 flex-auto basis-40" />
      <Button type="submit" size="sm" variant="primary">{t('Save')}</Button>
      <Button type="button" size="sm" variant="ghost" onClick={close}>{t('Cancel')}</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => act(deleteReading(reading.id).then((undo) => { showUndoToast(t('Deleted the reading'), undo); close() }))}>{t('Delete')}</Button>
      {error && <ErrorText className="basis-full">{error}</ErrorText>}
    </form>
  )
}

/** `editable`: readings can be changed; an automatic measure's can only be deleted (spec: Recording readings). */
function History({ m, readings, today, editable }: { m: Shown; readings: readonly GoalMetricEntry[]; today: string; editable: boolean }) {
  const [editing, setEditing] = useState<string | null>(null)
  const newest = [...readings].reverse()
  if (newest.length === 0) return null
  return (
    <section className="mb-6" aria-label={t('History')}>
      <h2 className="mb-2 text-meta font-medium text-muted">{t('History')}</h2>
      <ul className="space-y-1" data-measure-history>
        {newest.map((r) => (
          <li key={r.id}>
            {editing === r.id ? <EditReading m={m} reading={r} today={today} close={() => setEditing(null)} /> : (
              <div className="flex min-h-8 items-center gap-3 text-meta">
                <span className="w-24 shrink-0 tabular-nums text-muted">{formatShort(r.date ?? '')}</span>
                {isActivityReading(r) ? (
                  // Worked out from an activity's logs (activities D4): change the activity's day total to change it.
                  <span className="min-w-0 flex-1 truncate tabular-nums text-default" data-activity-reading={r.activity.id}>
                    {t('{title} ×{count} · {amount}', { title: r.activity.title, count: amountText(r.activity.count, ''), amount: readingText(m, r) })}
                  </span>
                ) : <>
                  <span className="font-medium tabular-nums text-default">{readingText(m, r)}</span>
                  <span className="min-w-0 flex-1 truncate text-muted">{r.note}</span>
                </>}
                {isActivityReading(r) ? null : editable
                  ? <Button type="button" size="sm" variant="ghost" disabled={editing !== null} onClick={() => setEditing(r.id)}>{t('Edit')}</Button>
                  : <Button type="button" size="sm" variant="ghost" onClick={() => act(deleteReading(r.id).then((undo) => showUndoToast(t('Deleted the reading'), undo)))}>{t('Delete')}</Button>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function MeasurePage({ id }: { id: string }) {
  const today = useToday()
  const model = useGoalsModel(today)
  const [editing, setEditing] = useState(false)
  const tasks = model.ctx.allTasks ?? model.ctx.tasks
  const ref = parseHabitRef(id)
  const series = ref ? tasks.find((x) => x.id === ref.seriesId && !x.deleted_at) : undefined
  const measure = ref ? undefined : model.measures.find((m) => m.id === id && !m.deleted_at)
  const back = { label: t('Measures'), onClick: () => navigate({ view: 'goals', tab: 'measures' }) }

  if (!measure && !(ref && series)) {
    return (
      <PageBody width="form" data-measure-missing>
        <PageHeader title={t('Measure')} back={back} />
        <EmptyState title={t('Measure not found')} control={<Button size="sm" variant="secondary" onClick={back.onClick}>{t('Back to Measures')}</Button>} />
      </PageBody>
    )
  }

  const title = measure ? measure.title : habitNumberTitle(series!.title, ref!.number, ref!.weeks)
  const m: Shown = measure ? { ...measure, ...shownAs(measure) } : habitNumberMeasure(series!, ref!)
  const readings = measure ? measureReadings(measure.id, model.goals, model.rawEntries)
    : habitNumberSeries(ref!, tasks, today, model.ctx.habitOpts, addDaysISO(today, -CHART_DAYS))
  const locale = currentLocale()
  const now = measureValueAt(m.kind, readings, today)
  const change = measureChange(m, readings, today, 4, addDaysISO)
  const usedBy = model.goals.filter((g) => g.metric_measure_id === id)
  const points = runningValues(m.kind, readings).map((r) => ({ date: r.date ?? '', value: r.value }))
  const chart = measureChart(points, today, CHART_DAYS, m.format === 'duration' ? DURATION_UNIT : m.format === 'percent' ? '' : m.unit, m.format === 'percent')
  const editable = !!measure && measure.kind !== 'automatic'

  return (
    <PageBody width="wide" data-measure-page={id}>
      <PageHeader title={title} back={back} help="measures"
        overflow={measure && (
          <>
            <MenuItem label={t('Edit')} icon="pencil" onSelect={() => setEditing(true)} data-measure-edit />
            <PinToTodayItem kind="measure" id={measure.id} />
            <MenuItem label={t('Delete')} icon="trash-2" danger onSelect={() => act(deleteMeasure(measure).then((undo) => {
              showUndoToast(t('Deleted {title}', { title: measure.title }), undo)
              navigate({ view: 'goals', tab: 'measures' })
            }))} />
          </>
        )} />

      <dl className={`mb-6 grid grid-cols-1 gap-3 ${usedBy.length ? 'sm:grid-cols-2' : ''}`}>
        <div className="surface-card p-3" data-measure-fact="value">
          <dt className="sr-only">{t('Value')}</dt>
          <dd className="text-display tabular-nums text-strong" data-measure-now>{now === null ? '–' : formatMeasure(m, now, locale)}</dd>
          {change.delta !== null && change.delta !== 0 && (
            <dd className={`text-meta tabular-nums ${change.better ? 'text-success' : 'text-danger'}`}>
              {t('{change} over {period}', { change: `${change.delta > 0 ? '+' : '−'}${formatMeasure(m, Math.abs(change.delta), locale)}`, period: periodName(4) })}
            </dd>
          )}
          {(measure?.kind === 'automatic' || ref) && (
            <dd className="text-meta text-muted">{measure?.kind === 'automatic' ? sourceName(measure.auto_source) : t('From {habit}', { habit: series!.title })}</dd>
          )}
        </div>
        {usedBy.length > 0 && <div className="surface-card p-3" data-measure-fact="used-by">
          <dt className="text-meta text-muted">{t('Used by')}</dt>
          {usedBy.map((g) => (
            <dd key={g.id}>
              <button type="button" className="truncate text-body text-default underline-offset-2 hover:underline" onClick={() => navigate({ view: 'goals', id: g.id })}><GoalTitle goal={g} /></button>
            </dd>
          ))}
        </div>}
      </dl>

      {editable && <div className="mb-6"><RecordForm measure={measure!} m={m} today={today} /></div>}

      <section className="surface-card mb-6 p-4 sm:p-5" aria-label={t('Chart')}>
        <GoalChart chart={chart} />
      </section>

      {measure && <History m={m} readings={readings} today={today} editable={editable} />}

      {editing && measure && <MeasureForm measure={measure} habits={tasks} onClose={() => setEditing(false)} />}
    </PageBody>
  )
}
