import { useState, type KeyboardEvent } from 'react'
import { servingOf, amountText } from '../../../lib/activities'
import { logActivity } from '../../../lib/activityActions'
import { categoryGroups, sortByName } from '../../../lib/categoryGroups'
import { useFeature } from '../../../lib/features'
import { useLabels } from '../../../lib/localData'
import { toggleTracking, useRunningEntry } from '../../../lib/timeEntries'
import { openHelp } from '../../../lib/helpRequest'
import { t } from '../../../lib/i18n'
import type { Task } from '../../../lib/types'
import { Button, EmptyState, Icon, IconButton, Input, ListGroupHeader, match } from '../../../ui'
import { composing } from '../../../lib/composeKey'
import { categoryOptions } from '../../CategoryMenu'
import { act } from '../../actionError'
import { showUndoToast } from '../../bulk/toastStore'
import { navigate } from '../../router'
import { habitHue } from '../habitText'
import { HabitTile, tileTitle } from '../HabitTile'
import { effectsLine } from './effectText'
import { LogDialog, type LogMode } from './LogDialog'
import type { ActivitiesModel } from './useActivitiesModel'
import { useLogPress } from './useLogPress'

export function useActivityActions(activity: Task, today: string, ask: () => void) {
  const open = useLogPress(() => navigate({ view: 'habits', tab: 'activities', activity: activity.id }), ask)
  const log = useLogPress(() => {
    act(logActivity(activity.id, undefined, { today }).then((r) => { if (r) showUndoToast(r.label, r.entry.id) }))
  }, ask)
  const amount = amountText(servingOf(activity), activity.habit_unit ?? '')
  return {
    open: { ...open, 'aria-label': t('Open {title}', { title: activity.title }) },
    log: { ...log, 'aria-label': t('Log {amount} {title}', { amount, title: activity.title }) },
  }
}

function ActivityRow({ activity, model, ask, tracking }: { activity: Task; tracking: boolean | null; model: ActivitiesModel; ask: (a: Task, mode: LogMode) => void }) {
  const { open, log } = useActivityActions(activity, model.today, () => ask(activity, { kind: 'add' }))
  const unit = activity.habit_unit ?? ''
  const serving = servingOf(activity)
  const total = model.totals(activity.id).get(model.today) ?? 0
  const line = effectsLine(model.effectsOf(activity.id), model.measures, model.goals, model.stats)
  return (
    <li className="flex items-stretch gap-1 rounded-control hover:bg-hover" data-activity-row={activity.id}>
      <button type="button" {...open} data-activity-open
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-control px-2 py-2.5 text-start">
        <ActivityIcon activity={activity} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-body font-medium text-strong">{tileTitle(activity, '')}{(serving !== 1 || unit) && <span className="text-meta font-normal text-muted"> · {amountText(serving, unit)}</span>}</span>
          {line && <span className="truncate text-meta text-muted" data-activity-effects>{line}</span>}
        </span>
        <span className="shrink-0 text-body font-medium tabular-nums text-strong" data-activity-today>{total ? amountText(total, unit) : ''}</span>
      </button>
      {tracking !== null && (
        <IconButton icon={tracking ? 'square' : 'timer'}
          label={tracking ? t('Stop tracking {title}', { title: activity.title }) : t('Start tracking {title}', { title: activity.title })}
          onClick={() => act(toggleTracking(activity.id))} className="self-center" />
      )}
      <button type="button" {...log} data-activity-log
        className="flex w-11 shrink-0 items-center justify-center rounded-control text-default hover:bg-surface hover:text-strong">
        <Icon name="plus" size="sm" />
      </button>
    </li>
  )
}

function ActivityIcon({ activity }: { activity: Task }) {
  return <span data-hue={habitHue(activity)}><HabitTile series={activity} size="sm" /></span>
}

// Activity rows have no drag handle, so neither they nor their headings keep the touch
// screen's room before a task row (`--row-lead`): a heading starts at the tiles' edge, and
// the tiles line up with the page title and the search field.
const headerAlignment = '[&_[data-group-chevron-slot]]:hidden ps-2!'

function DayTotals({ title, date, model, ask }: { title: string; date: string; model: ActivitiesModel; ask: (a: Task, mode: LogMode) => void }) {
  const rows = model.logged.map((a) => ({ a, total: model.totals(a.id).get(date) ?? 0 })).filter((x) => x.total > 0)
  if (rows.length === 0) return null
  return (
    <section className="mb-6" aria-label={title} data-activity-day={date}>
      <ListGroupHeader title={title} bar className={headerAlignment} />
      <ul>
        {rows.map(({ a, total }) => (
          <li key={a.id}>
            <button type="button" onClick={() => ask(a, { kind: 'total', date, total })} data-activity-total={a.id}
              aria-label={t('{title}: {amount}', { title: a.title, amount: amountText(total, a.habit_unit ?? '') })}
              className="flex min-h-11 w-full items-center gap-3 rounded-control px-2 py-1.5 text-start text-body hover:bg-hover">
              <ActivityIcon activity={a} />
              <span className="min-w-0 flex-1 truncate text-default">{tileTitle(a, '')}</span>
              <span className="shrink-0 font-medium tabular-nums text-strong">{amountText(total, a.habit_unit ?? '')}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Activities whose name matches `query`, best first (exact, word prefix, then fuzzy). */
export function searchActivities(activities: readonly Task[], query: string): Task[] {
  const q = query.trim()
  if (!q) return [...activities]
  return activities.map((a) => ({ a, m: match(q, a.title) })).filter((x) => x.m.tier > 0)
    .sort((x, y) => y.m.tier - x.m.tier || x.m.gaps - y.m.gaps || x.a.title.localeCompare(y.a.title))
    .map((x) => x.a)
}

export function ActivitiesTab({ model, onNew }: { model: ActivitiesModel; onNew: () => void }) {
  const [asking, setAsking] = useState<{ activity: Task; mode: LogMode } | null>(null)
  const [query, setQuery] = useState('')
  const ask = (activity: Task, mode: LogMode) => setAsking({ activity, mode })
  const labels = useLabels()
  const grouped = categoryOptions.activities.group.use()
  const order = categoryOptions.activities.order.use()
  const tracking = useFeature('time-tracking')
  const running = useRunningEntry()
  const rows = (items: Task[], ranked = false) => <ul className="mb-6">{(ranked ? items : sortByName(items, order)).map((a) => <ActivityRow key={a.id} activity={a} model={model} ask={ask} tracking={tracking ? running?.task_id === a.id : null} />)}</ul>
  if (model.activities.length === 0) {
    // A one-off logged today or yesterday still shows, and corrects, under the empty state.
    return (
      <>
        <EmptyState title={t('Log things whenever they happen, such as a takeaway or a coffee.')}
          control={(
            <div className="flex gap-2">
              <Button size="sm" variant="primary" onClick={onNew}>{t('New activity')}</Button>
              <Button size="sm" variant="ghost" onClick={(e) => openHelp('activities', e.currentTarget)} data-activities-help>{t('How activities work')}</Button>
            </div>
          )} />
        <DayTotals title={t('Today')} date={model.today} model={model} ask={ask} />
        <DayTotals title={t('Yesterday')} date={model.yesterday} model={model} ask={ask} />
        {asking && <LogDialog activity={asking.activity} mode={asking.mode} today={model.today} onClose={() => setAsking(null)} />}
      </>
    )
  }
  const found = query.trim() ? searchActivities(model.activities, query) : null
  // Enter logs the best match, as its + would, and clears the search for the next one.
  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (composing(e)) return
    if (e.key === 'Escape' && query) { e.preventDefault(); e.stopPropagation(); setQuery('') }
    if (e.key !== 'Enter' || !found?.length) return
    e.preventDefault()
    act(logActivity(found[0].id, undefined, { today: model.today }).then((r) => { if (r) showUndoToast(r.label, r.entry.id) }))
    setQuery('')
  }
  // Inset to the rows' edge, so the field and the tiles start on one line.
  const search = (
    <div className="mb-4 px-2"><Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onSearchKey}
      placeholder={t('Search activities')} aria-label={t('Search activities')} enterKeyHint="done" autoComplete="off" data-activity-search /></div>
  )
  if (found) {
    return (
      <div data-activities-list>
        {search}
        {found.length ? rows(found, true) : <p className="px-2 text-body text-muted" data-activity-no-match>{t('No activities match')}</p>}
        {asking && <LogDialog activity={asking.activity} mode={asking.mode} today={model.today} onClose={() => setAsking(null)} />}
      </div>
    )
  }
  const groups = grouped === 'stat'
    ? model.statGroups().map(({ stat, activities }) => ({ id: stat?.id, title: stat?.title ?? t('No stat'), activities }))
    : grouped === 'category' ? categoryGroups(model.activities, labels).map(({ label, items }) => ({
        id: label?.id, title: label?.name ?? t('Uncategorised'), activities: items,
      })) : null
  return (
    <div data-activities-list>
      {search}
      {groups ? groups.map(({ id, title, activities }) => {
        return <section key={id ?? 'none'} aria-label={title} data-activity-group className="mb-8">
          <ListGroupHeader title={title} bar className={headerAlignment} />
          {rows(activities)}
        </section>
      }) : rows(model.activities)}
      <DayTotals title={t('Today')} date={model.today} model={model} ask={ask} />
      <DayTotals title={t('Yesterday')} date={model.yesterday} model={model} ask={ask} />
      {asking && <LogDialog activity={asking.activity} mode={asking.mode} today={model.today} onClose={() => setAsking(null)} />}
    </div>
  )
}
