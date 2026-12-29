import { swipeSelection } from '../../swipeSelection'
import { useBelowStickyHeader } from '../../bulk/useBelowStickyHeader'
import { useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { servingOf, amountText } from '../../../lib/activities'
import { logActivity } from '../../../lib/activityActions'
import { categoryGroups, sortByName } from '../../../lib/categoryGroups'
import { useFeature } from '../../../lib/features'
import { useLabels, useLabelsOfEveryWorkspace, useTrackerSections } from '../../../lib/localData'
import { toggleTracking, useRunningEntry } from '../../../lib/timeEntries'
import { openHelp } from '../../../lib/helpRequest'
import { t } from '../../../lib/i18n'
import type { Task } from '../../../lib/types'
import { ActionMenu, type ActionGroup, type ActionItem, Button, EmptyState, Icon, IconButton, Input, LabelChips, ListGroupHeader, match, TruncatedText } from '../../../ui'
import { weekStartOf } from '../../../lib/dates'
import { activityTotals, TREND_WEEKS } from '../../../lib/activityTotals'
import { Sparkline } from '../../Sparkline'
import { composing } from '../../../lib/composeKey'
import { categoryOptions, useGrouping } from '../../CategoryMenu'
import { AddTrackerSection, TrackerSectionHeader } from '../../TrackerSections'
import { sectionGroups } from '../../../lib/trackerSections'
import type { Label, TrackerSection } from '../../../lib/types'
import type { ActivityTick } from './activityBulk'
import { act } from '../../actionError'
import { showUndoToast } from '../../bulk/toastStore'
import { requestQuickAddSheet } from '../../QuickAddSheet'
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

/** Columns after the name, each from the table width it needs (activities-table; as the projects table, D6). */
const COL = {
  // A phone's table is the name and a menu: Today joins the columns from the width Week needs.
  today: 'hidden @min-[30rem]/activities:table-cell',
  week: 'hidden @min-[30rem]/activities:table-cell',
  month: 'hidden @min-[36rem]/activities:table-cell',
  trend: 'hidden @min-[40rem]/activities:table-cell',
  labels: 'hidden @min-[48rem]/activities:table-cell',
  effects: 'hidden @min-[60rem]/activities:table-cell',
} as const
/** The table's selection, from the page (activities-select): each row's tick and the keys. */
export interface ActivitiesBulk {
  tickOf: (id: string) => ActivityTick
  onKey: (e: KeyboardEvent, id: string) => { handled: boolean; move?: number }
}

function ActivityRow({ activity, model, ask, tracking, bulk }: { activity: Task; tracking: boolean | null; model: ActivitiesModel; ask: (a: Task, mode: LogMode) => void; bulk?: ActivitiesBulk }) {
  const { open, log } = useActivityActions(activity, model.today, () => ask(activity, { kind: 'add' }))
  const tk = bulk?.tickOf(activity.id)
  // A click opens the activity; with Ctrl, ⌘ or Shift, or while the boxes show, it ticks the row instead.
  const onOpenClick = (e: MouseEvent) => {
    if (tk && (tk.shown || e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); tk.onTick(e.shiftKey); return }
    open.onClick()
  }
  const onOpenKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const sel = bulk?.onKey(e, activity.id)
    if (sel?.handled) {
      e.preventDefault()
      e.stopPropagation()
      if (sel.move) {
        const opens = [...document.querySelectorAll<HTMLElement>('[data-activities-list] [data-activity-open]')]
        opens[opens.indexOf(e.currentTarget) + sel.move]?.focus()
      }
      return
    }
    open.onKeyDown(e)
  }
  // Every workspace's labels: the list shows activities from every workspace.
  const allLabels = useLabelsOfEveryWorkspace()
  const unit = activity.habit_unit ?? ''
  const serving = servingOf(activity)
  const c = activityTotals(model.totals(activity.id), model.today, weekStartOf(model.today))
  const line = effectsLine(model.effectsOf(activity.id), model.measures, model.goals, model.stats)
  const labels = (activity.labels ?? []).map((id) => allLabels.find((l) => l.id === id && !l.deleted_at)).filter((l) => !!l)
  const amount = (n: number) => n ? amountText(n, unit) : <span className="text-faint">–</span>
  const phoneActions: ActionGroup[] = [
    { items: [
      { kind: 'action', id: 'log', label: t('Log {amount}', { amount: amountText(serving, unit) }), icon: 'plus',
        onSelect: () => act(logActivity(activity.id, undefined, { today: model.today }).then((r) => { if (r) showUndoToast(r.label, r.entry.id) })) },
      { kind: 'action', id: 'log-amount', label: t('Log an amount…'), icon: 'pencil', closeBeforeSelect: true, onSelect: () => ask(activity, { kind: 'add' }) },
    ] },
    { items: [
      ...(tracking !== null ? [{ kind: 'action', id: 'track', label: tracking ? t('Stop tracking') : t('Start tracking'), icon: tracking ? 'square' : 'timer', onSelect: () => act(toggleTracking(activity.id)) } satisfies ActionItem] : []),
      { kind: 'action', id: 'schedule', label: t('Schedule a task'), icon: 'calendar-days', closeBeforeSelect: true, onSelect: () => { requestQuickAddSheet({ activity: { id: activity.id, name: activity.title } }) } },
    ] },
  ]
  return (
    <tr {...swipeSelection(tk)} className={`group ${tk?.ticked ? 'bg-accent-soft' : 'hover:bg-hover'}`} data-activity-row={activity.id} data-ticked={tk?.ticked || undefined}>
      <td className="py-0">
        <button type="button" {...open} onClick={onOpenClick} onKeyDown={onOpenKey} data-activity-open={activity.id} aria-pressed={tk?.shown ? tk.ticked : undefined}
          className="flex min-h-11 w-full min-w-0 items-center gap-3 rounded-control px-2 py-2 text-start">
          {/* While the boxes show, a row's box stands where its icon is (as on the All projects table). */}
          {tk?.shown
            ? <span className="flex size-7 shrink-0 items-center justify-center"><span aria-hidden className={`flex h-4 w-4 items-center justify-center rounded-[4px] border ${tk.ticked ? 'border-accent bg-accent text-on-accent' : 'border-strong'}`} data-activity-tick>{tk.ticked && <Icon name="check" size={12} />}</span></span>
            : <ActivityIcon activity={activity} />}
          <span className="flex min-w-0 flex-1 flex-col">
            {/* On a phone the name wraps rather than cut; with room for the columns it keeps one line. */}
            <span className="break-words text-body font-medium text-strong @min-[30rem]/activities:truncate">{tileTitle(activity, '')}{(serving !== 1 || unit) && <span className="hidden text-meta font-normal text-muted @min-[30rem]/activities:inline" data-activity-serving> · {amountText(serving, unit)}</span>}</span>
            {/* Under the name until the table has room for its own column. */}
            {line && <span className="break-words text-meta text-muted @min-[30rem]/activities:truncate @min-[60rem]/activities:hidden" data-activity-effects>{line}</span>}
          </span>
        </button>
      </td>
      <td className={`${COL.today} py-0 text-end`} data-activity-today>
        {/* Today's total, corrected in place (activities-select: the day totals under the list are gone). */}
        {c.d > 0 && (
          <button type="button" onClick={() => ask(activity, { kind: 'total', date: model.today, total: c.d })} data-activity-total={activity.id}
            aria-label={t('{title} today: {amount}', { title: activity.title, amount: amountText(c.d, unit) })}
            className="min-h-11 rounded-control px-2 text-body font-medium tabular-nums text-strong hover:bg-surface">{amountText(c.d, unit)}</button>
        )}
        {/* Nothing today: a dash like Week and Month, so the column never stands empty under its name. */}
        {c.d === 0 && <span className="px-2 text-body text-faint">–</span>}
      </td>
      <td className={`${COL.week} px-2 text-end text-body tabular-nums text-muted`} data-activity-week>{amount(c.w)}</td>
      <td className={`${COL.month} px-2 text-end text-body tabular-nums text-muted`} data-activity-month>{amount(c.m)}</td>
      <td className={`${COL.trend} ps-6 pe-2`} data-activity-trend>
        <Sparkline values={c.weeks} />
        {/* The chart is decorative: its weekly totals, oldest first, for screen readers. */}
        <span className="sr-only">{t('Last {n} weeks: {totals}', { n: TREND_WEEKS, totals: c.weeks.map((n) => amountText(n, unit)).join(', ') })}</span>
      </td>
      <td className={`${COL.labels} px-2`}>{labels.length > 0 && <LabelChips labels={labels} />}</td>
      <td className={`${COL.effects} px-2 text-meta text-muted`}>
        {/* The whole line on hover and keyboard focus when the column cuts it. */}
        {line && <TruncatedText text={line} className="block" data-effects-line="" />}
      </td>
      <td className="py-0">
        {/* On a phone the row's actions are in one menu. */}
        <span className="flex justify-end @min-[30rem]/activities:hidden">
          <ActionMenu label={t('Actions for {title}', { title: activity.title })} title={activity.title} groups={phoneActions}
            triggerClassName="flex size-11 shrink-0 items-center justify-center rounded-control text-muted hover:bg-surface hover:text-strong" />
        </span>
        <span className="hidden items-center justify-end @min-[30rem]/activities:flex">
          {tracking !== null && (
            <IconButton icon={tracking ? 'square' : 'timer'}
              label={tracking ? t('Stop tracking {title}', { title: activity.title }) : t('Start tracking {title}', { title: activity.title })}
              onClick={() => act(toggleTracking(activity.id))} />
          )}
          {/* A new task linked to this activity, in the quick-add sheet (activity-schedule-task). */}
          <IconButton icon="calendar-days" label={t('Schedule a task for {title}', { title: activity.title })} data-activity-schedule={activity.id}
            onClick={(e) => { requestQuickAddSheet({ activity: { id: activity.id, name: activity.title }, trigger: e.currentTarget }) }} />
          <button type="button" {...log} data-activity-log
            className="flex size-11 shrink-0 items-center justify-center rounded-control text-default hover:bg-surface hover:text-strong">
            <Icon name="plus" size="sm" />
          </button>
        </span>
      </td>
    </tr>
  )
}

/** The column names, in a header row of their own (`quiet`: kept for screen readers, at no height). */
function ColumnHead({ tracking, quiet }: { tracking: boolean; quiet?: boolean }) {
  const head = quiet ? 'h-0 px-2 py-0' : 'px-2 py-2 text-meta font-medium text-muted'
  const name = (s: string) => (quiet ? <span className="sr-only">{s}</span> : s)
  return (
    <thead>
      <tr>
        <th scope="col" className={`${head} text-start`}><span className="sr-only">{t('Activity')}</span></th>
        <th scope="col" className={`${COL.today} ${head} w-[5.5rem] text-end`}>{name(t('Today'))}</th>
        <th scope="col" className={`${COL.week} ${head} w-[5.5rem] text-end`}>{name(t('Week'))}</th>
        <th scope="col" className={`${COL.month} ${head} w-[5.5rem] text-end`}>{name(t('Month'))}</th>
        <th scope="col" className={`${COL.trend} ${head} w-[7.5rem] ps-6! text-start`}>{name(t('Trend'))}</th>
        <th scope="col" className={`${COL.labels} ${head} w-[6.5rem] text-start`}>{name(t('Labels'))}</th>
        <th scope="col" className={`${COL.effects} ${head} w-[9rem] text-start`}>{name(t('Effects'))}</th>
        <th scope="col" className={`${head} w-11 ${tracking ? '@min-[30rem]/activities:w-[8.25rem]' : '@min-[30rem]/activities:w-[5.5rem]'}`}><span className="sr-only">{t('Actions')}</span></th>
      </tr>
    </thead>
  )
}

/**
 * The activities as a table (activities-table): name, today, this week, this month, trend, labels, effects, then tracking and +.
 * Grouped, the column names stand once above the groups (`quietHead` in each group's table).
 */
function ActivitiesTable({ children, tracking, quietHead }: { children: ReactNode; tracking: boolean; quietHead?: boolean }) {
  return (
    <div className="@container/activities mb-6">
      <table className="w-full table-fixed border-collapse text-body" data-activities-table>
        <ColumnHead tracking={tracking} quiet={quietHead} />
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

/** A heading's count is of activities, not open tasks: read as items, as a section's is. */
const itemCount = (n: number) => t('{n, plural, one {# item} other {# items}}', { n })

/** The column names once, above the groups: each group's table names them only for screen readers. */
function ActivitiesColumns({ tracking }: { tracking: boolean }) {
  // It sticks under the page's own sticky header, never over it (PR 190 review).
  const ref = useRef<HTMLDivElement>(null)
  const { top, gap } = useBelowStickyHeader(ref, true)
  // The rule is inset like the rows' contents: from the tiles' edge to the last control's.
  // Shown at the rows' own container width, the width at which their totals show (PR 190 review).
  return (
    // Where shown, it also paints the page header's bottom margin above it, so rows never show between the two.
    <div ref={ref} style={{ top, '--below-head-gap': `${gap}px` } as CSSProperties} className="@container/activities sticky z-sticky mb-2 bg-surface" aria-hidden>
      <div className="relative hidden @min-[30rem]/activities:block before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-(--below-head-gap) before:bg-surface after:absolute after:inset-x-2 after:bottom-0 after:border-b after:border-default" data-activities-columns-band>
        <table className="w-full table-fixed border-collapse text-body" data-activities-columns>
          <ColumnHead tracking={tracking} />
        </table>
      </div>
    </div>
  )
}

function ActivityIcon({ activity }: { activity: Task }) {
  return <span data-hue={habitHue(activity)}><HabitTile series={activity} size="sm" /></span>
}

// Activity rows have no drag handle, so neither they nor their headings keep the touch
// screen's room before a task row (`--row-lead`): a heading starts at the tiles' edge, and
// the tiles line up with the page title and the search field.
const headerAlignment = '[&_[data-group-chevron-slot]]:hidden ps-2!'
// Grouped, a heading is a quiet label with its count: the column names' rule is the table's only line.
const quietHeading = `${headerAlignment} border-b-0!`

/**
 * One-offs logged today or yesterday (activities-select): they have no row of their own, so they are
 * listed here, each total corrected in place. Listed activities show today's total in the table.
 */
function OneOffs({ model, ask }: { model: ActivitiesModel; ask: (a: Task, mode: LogMode) => void }) {
  const days = [{ date: model.today, name: t('Today') }, { date: model.yesterday, name: t('Yesterday') }]
  const rows = model.logged.filter((a) => a.habit_one_off).flatMap((a) => days.map((d) => ({ a, ...d, total: model.totals(a.id).get(d.date) ?? 0 }))).filter((x) => x.total > 0)
  if (rows.length === 0) return null
  return (
    <section className="mb-6" aria-label={t('One-offs')} data-activity-one-offs>
      <ListGroupHeader title={t('One-offs')} bar className={headerAlignment} />
      <ul>
        {rows.map(({ a, date, name, total }) => (
          <li key={`${a.id}:${date}`}>
            <button type="button" onClick={() => ask(a, { kind: 'total', date, total })} data-activity-total={a.id} data-activity-day={date}
              aria-label={t('{title}, {day}: {amount}', { title: a.title, day: name, amount: amountText(total, a.habit_unit ?? '') })}
              className="flex min-h-11 w-full items-center gap-3 rounded-control px-2 py-1.5 text-start text-body hover:bg-hover">
              <ActivityIcon activity={a} />
              <span className="min-w-0 flex-1 truncate text-default">{tileTitle(a, '')}</span>
              <span className="shrink-0 text-meta text-muted">{name}</span>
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

type ActivityGroup = { id?: string; title: string; activities: Task[]; section?: TrackerSection | null }

/** The list's groups for a grouping, or null for one list (by section, stat or label). */
function activityGroups(model: ActivitiesModel, grouped: string | null | undefined, sections: readonly TrackerSection[], labels: readonly Label[]): ActivityGroup[] | null {
  return grouped === 'section'
    ? sectionGroups(model.activities, sections).map(({ section, items }) => ({ id: section?.id, title: section?.name ?? t('No section'), activities: items, section }))
    : grouped === 'stat'
    ? model.statGroups().map(({ stat, activities }) => ({ id: stat?.id, title: stat?.title ?? t('No stat'), activities }))
    : grouped === 'category' ? categoryGroups(model.activities, labels).map(({ label, items }) => ({
        id: label?.id, title: label?.name ?? t('No label'), activities: items,
      })) : null
}

/** The activities in the order the list shows them, each once (a range selection follows it, activities-select). */
export function useActivityOrder(model: ActivitiesModel): Task[] {
  const labels = useLabels()
  const grouped = useGrouping('activities')
  const sections = useTrackerSections('activities')
  const order = categoryOptions.activities.order.use()
  const groups = activityGroups(model, grouped, sections, labels)
  const flat = groups ? groups.flatMap((g) => sortByName(g.activities, order)) : sortByName(model.activities, order)
  const seen = new Set<string>()
  return flat.filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)))
}

export function ActivitiesTab({ model, onNew, bulk }: { model: ActivitiesModel; onNew: () => void; bulk?: ActivitiesBulk }) {
  const [asking, setAsking] = useState<{ activity: Task; mode: LogMode } | null>(null)
  const [query, setQuery] = useState('')
  const ask = (activity: Task, mode: LogMode) => setAsking({ activity, mode })
  const labels = useLabels()
  const grouped = useGrouping('activities')
  const sections = useTrackerSections('activities')
  const order = categoryOptions.activities.order.use()
  const tracking = useFeature('time-tracking')
  const running = useRunningEntry()
  const rows = (items: Task[], ranked = false, quietHead = false) => <ActivitiesTable tracking={!!tracking} quietHead={quietHead}>{(ranked ? items : sortByName(items, order)).map((a) => <ActivityRow key={a.id} activity={a} model={model} ask={ask} bulk={bulk} tracking={tracking ? running?.task_id === a.id : null} />)}</ActivitiesTable>
  // Grouped by section, the sections and Add section stay even with no activity in them.
  if (model.activities.length === 0 && grouped !== 'section') {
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
        <OneOffs model={model} ask={ask} />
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
  const groups = activityGroups(model, grouped, sections, labels)
  return (
    <div data-activities-list>
      {search}
      {groups ? (
        <>
        {/* The column names once, kept in view while the list scrolls. */}
        <ActivitiesColumns tracking={!!tracking} />
        <div>
          {groups.map(({ id, title, activities, section }) => {
        return <section key={id ?? 'none'} aria-label={title} data-activity-group className="mb-2 [&>div]:mb-0">
          {section !== undefined
            ? <TrackerSectionHeader section={section} title={title} count={activities.length} className={quietHeading} first={section?.id === sections[0]?.id} last={section?.id === sections.at(-1)?.id} />
            : <ListGroupHeader title={title} count={activities.length} countLabel={itemCount} className={quietHeading} />}
          {activities.length > 0 && rows(activities, false, true)}
        </section>
          })}
        </div>
        </>
      ) : rows(model.activities)}
      {grouped === 'section' && <AddTrackerSection tab="activities" />}
      <OneOffs model={model} ask={ask} />
      {asking && <LogDialog activity={asking.activity} mode={asking.mode} today={model.today} onClose={() => setAsking(null)} />}
    </div>
  )
}
