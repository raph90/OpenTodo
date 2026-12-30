// The Habits screen (OpenSpec change habits-home, design D9): every open habit by
// part of the day (Morning, Afternoon, This Evening, then Any time), ordered by time
// and title, then a folded Graduated group; /habits/<id> is a habit's page (habits-polish D3). One title row of chrome; rendered from
// the device's rows only, offline too. While Habits is not on, the address says so.
import { useState } from 'react'
import { habitStats, keptDays } from '../../lib/habits'
import { resume } from '../../lib/habitActions'
import { useHabitsEnabled } from '../../lib/habitPrefs'
import { t } from '../../lib/i18n'
import { Button, EmptyState, Icon, IconButton, type IconName, ListGroupHeader, MenuItem, PageBody, PageHeader, SegmentedControl, useMediaQuery, type HueName } from '../../ui'
import { habitsTabOf, storedHabitsTab, type HabitsTab } from './habitsTab'
import { useLabelsOfEveryWorkspace, useTrackerSections } from '../../lib/localData'
import { ActivitiesTab, useActivityOrder } from './activities/ActivitiesTab'
import { useActivityBulk } from './activities/activityBulk'
import { CategoryMenu } from '../CategoryMenu'
import { ActivityForm } from './activities/ActivityForm'
import { OneOffDialog } from './activities/OneOffDialog'
import { ActivityPage } from './activities/ActivityPage'
import { useActivitiesModel } from './activities/useActivitiesModel'
import { HabitBoard } from './HabitBoard'
import { HabitsOverview } from './HabitsOverview'
import { GoalTrackerStrip } from '../goals/GoalTrackers'
import type { Task } from '../../lib/types'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { navigate } from '../router'
import { useToday } from '../useViews'
import { openHabitForm } from './habitFormStore'
import { HabitPage } from './HabitPage'
import { HabitRow } from './HabitRow'
import { PartnerPage } from './partners/PartnerPage'
import { CheeringSection, InvitationsSection, TogetherSection, togetherIds } from './partners/PartnerSections'
import { usePartners } from './partners/usePartners'
import { DayNoteHost } from './DayNoteDialog'
import { AmountHost } from './AmountDialog'
import { GROUP_TITLE, progressText, useHabitsModel, useInstancesView } from './useHabitsModel'
import { DoneToday, useDoneSplit } from './DoneToday'

export const STARTERS = [() => t('Drink water'), () => t('Read 10 minutes'), () => t('Walk after lunch')]

const STARTER_CARDS: { title: () => string; meta: () => string; icon: IconName; hue: HueName }[] = [
  { title: () => t('Drink water'), meta: () => t('Every day · 8 glasses'), icon: 'sparkles', hue: 'blue' },
  { title: () => t('Read 10 minutes'), meta: () => t('Evening · 1 page on hard days'), icon: 'book-open', hue: 'indigo' },
  { title: () => t('Walk after lunch'), meta: () => t('Afternoon · After lunch'), icon: 'activity', hue: 'green' },
  { title: () => t('Morning stretch'), meta: () => t('Morning · 2 min fallback'), icon: 'sunrise', hue: 'yellow' },
  { title: () => t('Workout'), meta: () => t('3 times a week · Strength'), icon: 'dumbbell', hue: 'pink' },
  { title: () => t('Evening journal'), meta: () => t('Evening · 1 line before bed'), icon: 'moon', hue: 'violet' },
]

export function HabitsOff() {
  return (
    <PageBody width="form" data-habits-off>
      <PageHeader title={t('Habits')} />
      <EmptyState icon="leaf" title={t('Habits is off')}
        control={<Button size="sm" variant="secondary" onClick={() => navigate({ view: 'settings', section: 'account', page: 'profile', anchor: 'how-you-work' })}>{t('How you work')}</Button>} />
    </PageBody>
  )
}

export { storedHabitsTab }

/** The Habits | Activities switch, in the header's actions so the chrome keeps its two rows (activities D6). */
export function HabitsTabs({ tab }: { tab: HabitsTab }) {
  const pick = (next: HabitsTab) => {
    storedHabitsTab.set(next)
    navigate(next === 'activities' ? { view: 'habits', tab: 'activities' } : { view: 'habits' })
  }
  return <SegmentedControl label={t('Habits space')} value={tab} onChange={pick} options={[{ id: 'habits', label: t('Habits') }, { id: 'activities', label: t('Activities') }]} />
}

export default function HabitsScreen({ id, tab: routeTab, activity, partner }: { id?: string; tab?: 'activities'; activity?: string; partner?: string } = {}) {
  const on = useHabitsEnabled()
  const today = useToday()
  const stored = storedHabitsTab.use()
  const activities = useActivitiesModel(today)
  // The Activities table's selection (activities-select): its bar, its rows' ticks and its menu items.
  const activityBulk = useActivityBulk(useActivityOrder(activities), { sections: useTrackerSections('activities'), labels: useLabelsOfEveryWorkspace(), today })
  const [creatingActivity, setCreatingActivity] = useState(false)
  const [loggingOneOff, setLoggingOneOff] = useState(false)
  // A bare /habits opens the tab chosen last; /habits/activities opens Activities.
  const tab = habitsTabOf({ id, tab: routeTab }, stored)
  const model = useHabitsModel(today, today)
  const opts = model.opts
  const instances = useInstancesView(model.open)
  // From 640 px the habits are a week board under the week's tiles (habits-board D1); below, the rows.
  const board = useMediaQuery('(min-width: 40rem)')
  const phone = !useMediaQuery('(min-width: 48rem)')
  // Habits done or skipped today leave their part of the day for a folded group (fork: habits-done-today).
  const { groups: split, done, settled } = useDoneSplit(model.groups, model.open, model.rowsOf, today, opts, id ?? null)
  const views = usePartners() ?? []
  // An invitation is answered here while Habits is still off (habit-partners).
  if (partner) return <PartnerPage key={partner} id={partner} />
  if (!on) return model.loaded ? <HabitsOff /> : null
  if (id) return <HabitPage key={id} id={id} />
  if (activity) return <ActivityPage key={activity} id={activity} model={activities} />
  if (tab === 'activities') {
    return (
      <PageBody width="wide" data-activities-page>
        {/* A phone's bar has two slots: the way back to Habits (as Habits has the way here) and New activity. */}
        <PageHeader title={t('Activities')} help="activities" barActions
          overflow={(
            <>
              <MenuItem label={t('Log a one-off…')} icon="sparkles" onSelect={() => setLoggingOneOff(true)} data-log-one-off />
              <CategoryMenu tab="activities" />
              {activities.activities.length > 0 && <>{activityBulk.selectItem}{activityBulk.selectAllItem}</>}
            </>
          )}
          actions={phone ? (
            <>
              <IconButton icon="leaf" label={t('Habits')} onClick={() => navigate({ view: 'habits' })} className="touch-target" data-open-habits />
              <IconButton icon="plus" label={t('New activity')} onClick={() => setCreatingActivity(true)} className="touch-target" data-new-activity />
            </>
          ) : (
            <div className="flex items-center gap-2">
              <HabitsTabs tab="activities" />
              <Button variant="primary" size="sm" icon="plus" onClick={() => setCreatingActivity(true)} data-new-activity>{t('New activity')}</Button>
            </div>
          )} />
        <ActivitiesTab model={activities} onNew={() => setCreatingActivity(true)} bulk={activityBulk} />
        {activityBulk.bar}
        {creatingActivity && <ActivityForm onClose={() => setCreatingActivity(false)} />}
        {loggingOneOff && <OneOffDialog model={activities} onClose={() => setLoggingOneOff(false)} />}
      </PageBody>
    )
  }
  const hue = model.hue
  const together = togetherIds(views, model.open)
  // A together habit shows in its Together section, not its part of the day (habit-partners).
  const groups = split.map(({ g, items }) => ({ g, items: items.filter((x) => !together.has(x.id)) })).filter((x) => x.items.length > 0)
  return (
    <PageBody width={board ? 'wide' : 'form'} data-habits-page>
      <PageHeader title={t('Habits')} help="habits" meta={progressText(model.progress, true)}
        actions={(
          <div className="flex items-center gap-2">
            <HabitsTabs tab="habits" />
            <Button variant="primary" size="sm" icon="plus" onClick={() => openHabitForm()} data-new-habit>{t('New habit')}</Button>
          </div>
        )} />
      {model.count === 0 && model.graduated.length === 0 && views.length === 0 && (
        <section className="py-8" data-habit-starters>
          <div className="mb-6 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-heading font-semibold text-strong">{t('Start with something small')}</h2>
              <p className="mt-1 text-body text-muted">{t('Pick a starter to pre-fill the drawer, or create your own habit.')}</p>
            </div>
            <Button variant="primary" size="sm" icon="plus" onClick={() => openHabitForm()}>{t('Create custom')}</Button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {STARTER_CARDS.map((card) => {
              const title = card.title()
              return (
                <button
                  key={title}
                  type="button"
                  data-hue={card.hue}
                  onClick={() => openHabitForm({ title })}
                  className="surface-card group flex items-start gap-3 rounded-card p-4 text-start transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-hue-soft text-hue-solid">
                    <Icon name={card.icon} size="sm" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-medium text-strong group-hover:text-accent">{title}</span>
                    <span className="mt-0.5 block text-meta text-muted">{card.meta()}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )}
      {board && model.count > 0 && <HabitsOverview habits={model.open} rowsOf={model.rowsOf} today={today} opts={opts} progress={model.progress} />}
      <GoalTrackerStrip today={today} scope="habits" />
      <InvitationsSection views={views} />
      {!board && <TogetherSection views={views} together={together} rowsOf={model.rowsOf} hue={hue} today={today} opts={opts} />}
      {board ? (groups.length > 0 || done.length > 0 || settled.length > 0) && <HabitBoard groups={groups} rowsOf={model.rowsOf} hue={hue} today={today} opts={opts} instances={instances} move={model.move} done={done} settled={settled} /> : groups.map(({ g, items }) => (
        <section key={g} aria-label={GROUP_TITLE[g]()} data-habit-group={g}>
          <ListGroupHeader title={GROUP_TITLE[g]()} />
          <ul className="space-y-0.5">
            {items.map((x) => {
              const rows = model.rowsOf(x)
              return <HabitRow key={x.id} series={x} rows={rows} stats={habitStats(x, rows, today, opts)} hue={hue(x)} today={today} opts={opts} instances={instances}
                place={{ part: items.map((y) => y.id), move: model.move }} />
            })}
          </ul>
        </section>
      ))}
      {!board && (
        <>
          {(['done', 'settled'] as const).map((kind) => (
            <DoneToday key={kind} kind={kind} habits={kind === 'done' ? done : settled}>
              {(x) => <HabitRow key={x.id} series={x} rows={model.rowsOf(x)} stats={habitStats(x, model.rowsOf(x), today, opts)} hue={hue(x)} today={today} opts={opts} instances={instances} />}
            </DoneToday>
          ))}
        </>
      )}
      {/* The board's days stay under the week's tiles; the cards follow it. */}
      {board && <TogetherSection views={views} together={together} rowsOf={model.rowsOf} hue={hue} today={today} opts={opts} />}
      <CheeringSection views={views} />
      <GraduatedGroup habits={model.graduated} rowsOf={model.rowsOf} hue={hue} />
      <DayNoteHost />
      <AmountHost />
    </PageBody>
  )
}

/** Graduated habits, folded, with how long each was kept and Resume (habits-home D7); shared with the phone screen. */
export function GraduatedGroup({ habits, rowsOf, hue }: { habits: readonly Task[]; rowsOf: (t: Task) => readonly Task[]; hue: (t: Task) => HueName }) {
  const [graduatedOpen, setGraduatedOpen] = useState(false)
  const today = useToday()
  const model = { graduated: habits, rowsOf }
  return (
    <>
      {habits.length > 0 && (
        <section aria-label={t('Graduated')} data-habit-group="graduated">
          <ListGroupHeader title={t('Graduated')} count={model.graduated.length} countLabel={(n) => t('{n, plural, one {# graduated habit} other {# graduated habits}}', { n })}
            collapsed={!graduatedOpen} onToggle={() => setGraduatedOpen((v) => !v)} />
          {graduatedOpen && (
            <ul className="space-y-0.5">
              {model.graduated.map((x) => (
                <li key={x.id} data-hue={hue(x)} data-graduated={x.id} className="flex min-h-11 items-center gap-3 rounded-control px-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-hue-soft ring-1 ring-hue-solid" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body text-default">{x.title || t('Untitled')}</span>
                    <span className="block text-meta text-muted" data-kept-for>{t('{n, plural, one {Kept for # day} other {Kept for # days}}', { n: keptDays(x, model.rowsOf(x), undefined, today) })}</span>
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => act(resume(x.id).then((r) => { if (r?.entry) showUndoToast(r.label, r.entry.id) }))} data-resume>{t('Resume')}</Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  )
}
