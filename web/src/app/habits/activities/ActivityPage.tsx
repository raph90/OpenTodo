// An activity's page (OpenSpec change activities, D6): its total over the last
// 4 weeks with a chart of daily totals, what it moves (editable in place), its
// history by day with each total editable, and Edit and Delete in the menu.
import { useState } from 'react'
import { amountText } from '../../../lib/activities'
import { deleteActivity } from '../../../lib/activityActions'
import { linkedSource } from '../../../lib/linkedActivities'
import { addDaysISO, formatInstant, formatShort } from '../../../lib/dates'
import { useFeature } from '../../../lib/features'
import { useCheckInSeries } from '../../../lib/liveData'
import { TimeTab } from '../../task-detail/TimeTab'
import { t } from '../../../lib/i18n'
import type { HabitTally, Task } from '../../../lib/types'
import { Button, EmptyState, Icon, ListGroupHeader, MenuItem, PageBody, PageHeader } from '../../../ui'
import { PinToTodayItem } from '../../today/TodayPins'
import { act } from '../../actionError'
import { showUndoToast } from '../../bulk/toastStore'
import { navigate } from '../../router'
import { habitHue } from '../habitText'
import { ActivityForm } from './ActivityForm'
import { ActivityLinks } from './ActivityLinks'
import { ActivityMaps } from './ActivityMaps'
import { EffectsEditor } from './EffectsEditor'
import { LogDialog, type LogMode } from './LogDialog'
import type { ActivitiesModel } from './useActivitiesModel'

const DAYS = 28

/** Bars of the daily totals, oldest first; hidden from assistive technology (the facts say the total). */
function DayBars({ values }: { values: readonly number[] }) {
  const max = Math.max(1, ...values)
  return (
    <div className="flex h-24 items-end gap-0.5" aria-hidden="true" data-activity-chart>
      {values.map((v, i) => <span key={i} className={`min-w-0 flex-1 ${v > 0 ? 'bg-chart-base' : 'bg-chart-seq-1'}`} style={{ height: v > 0 ? `${Math.max(6, (v / max) * 100)}%` : '2px' }} />)}
    </div>
  )
}

export function ActivityPage({ id, model }: { id: string; model: ActivitiesModel }) {
  const tracking = useFeature('time-tracking')
  const [editing, setEditing] = useState(false)
  const [asking, setAsking] = useState<LogMode | null>(null)
  const activity: Task | undefined = model.activities.find((a) => a.id === id)
  const checkInSeries = useCheckInSeries(model.tallies.flatMap((r) => r.series_id === id && r.checkin_id ? [r.checkin_id] : []))
  const back = { label: t('Activities'), onClick: () => navigate({ view: 'habits', tab: 'activities' }) }
  if (!activity) {
    return (
      <PageBody width="form" data-activity-missing>
        <PageHeader title={t('Activity')} back={back} />
        <EmptyState title={t('Activity not found')} control={<Button size="sm" variant="secondary" onClick={back.onClick}>{t('Back to Activities')}</Button>} />
      </PageBody>
    )
  }
  const unit = activity.habit_unit ?? ''
  const editingLog = asking?.kind === 'entry' ? model.activities.find((a) => a.id === asking.entry.series_id) : activity
  const totals = model.totals(activity.id)
  const days = Array.from({ length: DAYS }, (_, i) => addDaysISO(model.today, i - DAYS + 1))
  const values = days.map((d) => totals.get(d) ?? 0)
  const sum = values.reduce((a, v) => a + v, 0)
  const entries = new Map<string, HabitTally[]>()
  for (const row of model.tallies) {
    if (row.series_id !== activity.id || !row.date || row.deleted_at || !(row.count > 0)) continue
    const day = entries.get(row.date) ?? []
    day.push(row)
    entries.set(row.date, day)
  }
  for (const day of entries.values()) day.sort((a, b) => b.created_at - a.created_at || b.id.localeCompare(a.id))
  // A log inside a habit's check-in names the habit (checkin-activities).
  const habitOf = (row: HabitTally) => {
    if (!row.checkin_id) return null
    // The record may be taken back; the habit it names must still be visible.
    const seriesId = checkInSeries.get(row.checkin_id)
    const series = seriesId ? model.tasks.find((x) => x.id === seriesId) : undefined
    return series?.title || null
  }
  const fromHabit = (row: HabitTally) => {
    const habit = habitOf(row)
    return habit && <span className="text-muted" data-entry-from-habit> · {t('from {habit}', { habit })}</span>
  }
  const history = [...totals].filter(([d, v]) => v > 0 && d <= model.today).sort((a, b) => b[0].localeCompare(a[0]))
  return (
    <PageBody width="form" data-activity-page={id}>
      <PageHeader title={activity.title} back={back} help="activities" barActions
        meta={<span data-activity-total-4w>{t('{amount} in the last 4 weeks', { amount: amountText(sum, unit) })}</span>}
        actions={<Button size="sm" variant="primary" icon="plus" onClick={() => setAsking({ kind: 'add' })} data-activity-page-log>{t('Log')}</Button>}
        overflow={(
          <>
            <MenuItem label={t('Edit')} icon="pencil" onSelect={() => setEditing(true)} data-activity-edit />
            <PinToTodayItem kind="activity" id={activity.id} />
            <MenuItem label={t('Delete')} icon="trash-2" danger onSelect={() => act(deleteActivity(activity).then((r) => {
              if (r) showUndoToast(r.label, r.entry.id)
              navigate({ view: 'habits', tab: 'activities' })
            }))} data-activity-delete />
          </>
        )} />
      <section className="mb-6" aria-label={t('Daily totals')}>
        <DayBars values={values} />
        <div className="mt-1 flex justify-between text-hint tabular-nums text-faint" aria-hidden="true"><span>{formatShort(days[0])}</span><span>{formatShort(model.today)}</span></div>
      </section>
      {tracking && (
        <section className="mb-6" aria-label={t('Time entries')}>
          <ListGroupHeader title={t('Time entries')} bar />
          <TimeTab task={activity} readOnly={false} />
        </section>
      )}
      <section className="mb-6" aria-label={t('Moves')} data-activity-fact="moves">
        <ListGroupHeader title={t('Moves')} />
        <EffectsEditor source={activity} effects={model.effectsOf(activity.id)} measures={model.measures} goals={model.goals} stats={model.stats} />
      </section>
      <ActivityLinks activity={activity} model={model} />
      <ActivityMaps today={model.today} totals={totals} unit={unit} hue={habitHue(activity)} />
      {history.length > 0 && (
        <section aria-label={t('History')}>
          <ListGroupHeader title={t('History')} />
          <ul className="space-y-1" data-activity-history>
            {history.map(([date, total]) => {
              const logs = entries.get(date) ?? []
              const only = logs.length === 1 && !linkedSource(logs[0]) && logs[0].count === total ? logs[0] : null
              // A day with one log is that log: one row, which edits it.
              if (only) return (
                <li key={date}>
                  <button type="button" data-activity-entry={only.id} data-activity-history-day={date} onClick={() => setAsking({ kind: 'entry', entry: only })}
                    className="flex min-h-11 w-full items-center gap-3 rounded-control px-3 py-1.5 text-start text-meta hover:bg-hover">
                    <span className="w-24 shrink-0 tabular-nums text-muted">{formatShort(date)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="tabular-nums text-strong">{amountText(total, unit)}</span>{fromHabit(only)}
                      {only.note && <span className="block whitespace-pre-wrap wrap-anywhere text-muted">{only.note}</span>}
                    </span>
                    {only.device.includes(':log:') && only.created_at ? <span className="shrink-0 tabular-nums text-muted">{formatInstant(only.created_at, 'time')}</span> : null}
                    <Icon name="pencil" size="sm" className="shrink-0 text-muted" />
                  </button>
                </li>
              )
              return (
              <li key={date}>
                <button type="button" onClick={() => setAsking({ kind: 'total', date, total })} data-activity-history-day={date}
                  className="flex min-h-8 w-full items-center gap-3 rounded-control px-3 py-1.5 text-start text-meta hover:bg-hover">
                  <span className="w-24 shrink-0 tabular-nums text-muted">{formatShort(date)}</span>
                  <span className="flex-1 tabular-nums text-strong">{amountText(total, unit)}</span>
                </button>
                {entries.get(date)?.map((row) => {
                  const source = linkedSource(row)
                  const from = source && model.activities.find((a) => a.id === source.series_id)
                  if (source && from) return (
                    <Button key={row.id} variant="ghost" size="sm" data-linked-entry={row.id} onClick={() => setAsking({ kind: 'entry', entry: source })}>
                      {t('{amount} from {activity}', { amount: amountText(row.count, unit), activity: from.title })}
                    </Button>
                  )
                  return (
                  <button type="button" key={row.id} data-activity-entry={row.id} onClick={() => setAsking({ kind: 'entry', entry: row })}
                    className="flex min-h-11 w-full items-center gap-3 rounded-control px-3 py-1.5 text-start text-meta hover:bg-hover">
                    <span className="w-24 shrink-0 tabular-nums text-muted">
                      {row.device.includes(':log:') && row.created_at ? formatInstant(row.created_at, 'time') : t('Earlier log')}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="tabular-nums text-default">{amountText(row.count, unit)}</span>{fromHabit(row)}
                      {row.note && <span className="block whitespace-pre-wrap wrap-anywhere text-muted">{row.note}</span>}
                    </span>
                    <Icon name="pencil" size="sm" className="shrink-0 text-muted" />
                  </button>
                  )
                })}
              </li>
              )
            })}
          </ul>
        </section>
      )}
      {editing && <ActivityForm activity={activity} opensPage={false} onClose={() => setEditing(false)} />}
      {asking && editingLog && <LogDialog activity={editingLog} mode={asking} today={model.today} onClose={() => setAsking(null)} />}
    </PageBody>
  )
}
