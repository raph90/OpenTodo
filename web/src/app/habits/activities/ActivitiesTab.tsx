// The Activities tab of the Habits space (OpenSpec change activities, D6): one
// row per activity (a tap logs its usual serving, a long press asks for an
// amount, the chevron opens its page), then today's and yesterday's totals,
// each one editable.
import { useState } from 'react'
import { servingOf, amountText } from '../../../lib/activities'
import { logActivity } from '../../../lib/activityActions'
import { categoryGroups, sortByName } from '../../../lib/categoryGroups'
import { useFeature } from '../../../lib/features'
import { useLabels } from '../../../lib/localData'
import { toggleTracking, useRunningEntry } from '../../../lib/timeEntries'
import { openHelp } from '../../../lib/helpRequest'
import { t } from '../../../lib/i18n'
import type { Task } from '../../../lib/types'
import { Button, EmptyState, Icon, IconButton, isIconName, ListGroupHeader } from '../../../ui'
import { categoryOptions } from '../../CategoryMenu'
import { act } from '../../actionError'
import { showUndoToast } from '../../bulk/toastStore'
import { navigate } from '../../router'
import { effectsLine } from './effectText'
import { LogDialog, type LogMode } from './LogDialog'
import type { ActivitiesModel } from './useActivitiesModel'
import { useLogPress } from './useLogPress'

/** Log the usual serving with an Undo toast. */
export function logServing(activity: Task, today: string) {
  act(logActivity(activity.id, undefined, { today }).then((r) => { if (r) showUndoToast(r.label, r.entry.id) }))
}

function ActivityRow({ activity, model, ask, tracking }: { activity: Task; tracking: boolean | null; model: ActivitiesModel; ask: (a: Task, mode: LogMode) => void }) {
  const press = useLogPress(() => logServing(activity, model.today), () => ask(activity, { kind: 'add' }))
  const unit = activity.habit_unit ?? ''
  const serving = servingOf(activity)
  const total = model.totals(activity.id).get(model.today) ?? 0
  const line = effectsLine(model.effectsOf(activity.id), model.measures, model.goals, model.stats)
  const icon = <ActivityIcon activity={activity} />
  return (
    <li className="flex items-stretch rounded-control hover:bg-hover" data-activity-row={activity.id}>
      <button type="button" {...press} className="row-inset flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-control py-2 text-start"
        aria-label={t('Log {amount} {title}', { amount: amountText(serving, unit), title: activity.title })} data-activity-log>
        {icon}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-body text-default">{activity.title}{(serving !== 1 || unit) && <span className="text-muted"> · {amountText(serving, unit)}</span>}</span>
          {line && <span className="truncate text-meta text-muted" data-activity-effects>{line}</span>}
        </span>
        <span className="shrink-0 text-body tabular-nums text-strong" data-activity-today>{total ? amountText(total, unit) : ''}</span>
      </button>
      {tracking !== null && (
        <IconButton icon={tracking ? 'square' : 'timer'}
          label={tracking ? t('Stop tracking {title}', { title: activity.title }) : t('Start tracking {title}', { title: activity.title })}
          onClick={() => act(toggleTracking(activity.id))} className="self-center" />
      )}
      <button type="button" onClick={() => navigate({ view: 'habits', tab: 'activities', activity: activity.id })}
        className="touch-target flex shrink-0 items-center rounded-control px-2 text-faint hover:text-muted" aria-label={t('Open {title}', { title: activity.title })} data-activity-open>
        <Icon name="chevron-right" size="sm" className="rtl:-scale-x-100" />
      </button>
    </li>
  )
}

/** An activity's icon in the rows' 20 px lead, so group labels start where the names do. */
function ActivityIcon({ activity }: { activity: Task }) {
  return <span className="flex w-5 shrink-0 justify-center text-muted"><Icon name={isIconName(activity.habit_icon) ? activity.habit_icon : 'activity'} size="sm" /></span>
}

function DayTotals({ title, date, model, ask }: { title: string; date: string; model: ActivitiesModel; ask: (a: Task, mode: LogMode) => void }) {
  const rows = model.activities.map((a) => ({ a, total: model.totals(a.id).get(date) ?? 0 })).filter((x) => x.total > 0)
  if (rows.length === 0) return null
  return (
    <section className="mb-6" aria-label={title} data-activity-day={date}>
      <ListGroupHeader title={title} bar />
      <ul>
        {rows.map(({ a, total }) => (
          <li key={a.id}>
            <button type="button" onClick={() => ask(a, { kind: 'total', date, total })} data-activity-total={a.id}
              className="row-inset flex min-h-9 w-full items-center gap-2 rounded-control py-1.5 text-start text-meta hover:bg-hover">
              <ActivityIcon activity={a} />
              <span className="min-w-0 flex-1 truncate text-default">{a.title}</span>
              <span className="tabular-nums text-strong">{amountText(total, a.habit_unit ?? '')}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function ActivitiesTab({ model, onNew }: { model: ActivitiesModel; onNew: () => void }) {
  const [asking, setAsking] = useState<{ activity: Task; mode: LogMode } | null>(null)
  const ask = (activity: Task, mode: LogMode) => setAsking({ activity, mode })
  const labels = useLabels()
  const grouped = categoryOptions.activities.group.use()
  const order = categoryOptions.activities.order.use()
  const tracking = useFeature('time-tracking')
  const running = useRunningEntry()
  const rows = (items: Task[]) => <ul className="mb-6">{sortByName(items, order).map((a) => <ActivityRow key={a.id} activity={a} model={model} ask={ask} tracking={tracking ? running?.task_id === a.id : null} />)}</ul>
  if (model.activities.length === 0) {
    return (
      <EmptyState title={t('Log things whenever they happen, such as a takeaway or a coffee.')}
        control={(
          <div className="flex gap-2">
            <Button size="sm" variant="primary" onClick={onNew}>{t('New activity')}</Button>
            <Button size="sm" variant="ghost" onClick={(e) => openHelp('activities', e.currentTarget)} data-activities-help>{t('How activities work')}</Button>
          </div>
        )} />
    )
  }
  const groups = grouped === 'stat'
    ? model.statGroups().map(({ stat, activities }) => ({ id: stat?.id, title: stat?.title ?? t('No stat'), activities }))
    : grouped === 'category' ? categoryGroups(model.activities, labels).map(({ label, items }) => ({
        id: label?.id, title: label?.name ?? t('Uncategorised'), activities: items,
      })) : null
  return (
    <div data-activities-list>
      {groups ? groups.map(({ id, title, activities }) => {
        return <section key={id ?? 'none'} aria-label={title} data-activity-group>
          <ListGroupHeader title={title} bar />
          {rows(activities)}
        </section>
      }) : rows(model.activities)}
      <DayTotals title={t('Today')} date={model.today} model={model} ask={ask} />
      <DayTotals title={t('Yesterday')} date={model.yesterday} model={model} ask={ask} />
      {asking && <LogDialog activity={asking.activity} mode={asking.mode} today={model.today} onClose={() => setAsking(null)} />}
    </div>
  )
}
