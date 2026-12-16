// An activity's page (OpenSpec change activities, D6): its total over the last
// 4 weeks with a chart of daily totals, what it moves (editable in place), its
// history by day with each total editable, and Edit and Delete in the menu.
import { useState } from 'react'
import { amountText } from '../../../lib/activities'
import { deleteActivity } from '../../../lib/activityActions'
import { addDaysISO, formatShort } from '../../../lib/dates'
import { t } from '../../../lib/i18n'
import type { Task } from '../../../lib/types'
import { Button, EmptyState, ListGroupHeader, MenuItem, PageBody, PageHeader } from '../../../ui'
import { act } from '../../actionError'
import { showUndoToast } from '../../bulk/toastStore'
import { navigate } from '../../router'
import { ActivityForm } from './ActivityForm'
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
  const [editing, setEditing] = useState(false)
  const [asking, setAsking] = useState<LogMode | null>(null)
  const activity: Task | undefined = model.activities.find((a) => a.id === id)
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
  const totals = model.totals(activity.id)
  const days = Array.from({ length: DAYS }, (_, i) => addDaysISO(model.today, i - DAYS + 1))
  const values = days.map((d) => totals.get(d) ?? 0)
  const sum = values.reduce((a, v) => a + v, 0)
  const history = [...totals].filter(([d, v]) => v > 0 && d <= model.today).sort((a, b) => b[0].localeCompare(a[0]))
  return (
    <PageBody width="wide" data-activity-page={id}>
      <PageHeader title={activity.title} back={back} help="activities"
        actions={<Button size="sm" variant="primary" icon="plus" onClick={() => setAsking({ kind: 'add' })} data-activity-page-log>{t('Log')}</Button>}
        overflow={(
          <>
            <MenuItem label={t('Edit')} icon="pencil" onSelect={() => setEditing(true)} data-activity-edit />
            <MenuItem label={t('Delete')} icon="trash-2" danger onSelect={() => act(deleteActivity(activity).then((r) => {
              if (r) showUndoToast(r.label, r.entry.id)
              navigate({ view: 'habits', tab: 'activities' })
            }))} data-activity-delete />
          </>
        )} />
      <dl className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="surface-card p-3" data-activity-fact="total">
          <dt className="text-meta text-muted">{t('Last 4 weeks')}</dt>
          <dd className="text-display tabular-nums text-strong" data-activity-total-4w>{amountText(sum, unit)}</dd>
        </div>
        <div className="surface-card p-3" data-activity-fact="moves">
          <dt className="mb-2 text-meta text-muted">{t('Moves')}</dt>
          <dd><EffectsEditor source={activity} effects={model.effectsOf(activity.id)} measures={model.measures} goals={model.goals} /></dd>
        </div>
      </dl>
      <section className="mb-6" aria-label={t('Daily totals')}><DayBars values={values} /></section>
      {history.length > 0 && (
        <section aria-label={t('History')}>
          <ListGroupHeader title={t('History')} count={history.length} />
          <ul className="space-y-1" data-activity-history>
            {history.map(([date, total]) => (
              <li key={date}>
                <button type="button" onClick={() => setAsking({ kind: 'total', date, total })} data-activity-history-day={date}
                  className="flex min-h-8 w-full items-center gap-3 rounded-control px-3 py-1.5 text-start text-meta hover:bg-hover">
                  <span className="w-24 shrink-0 tabular-nums text-muted">{formatShort(date)}</span>
                  <span className="flex-1 tabular-nums text-strong">{amountText(total, unit)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {editing && <ActivityForm activity={activity} opensPage={false} onClose={() => setEditing(false)} />}
      {asking && <LogDialog activity={activity} mode={asking} today={model.today} onClose={() => setAsking(null)} />}
    </PageBody>
  )
}
