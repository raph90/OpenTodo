// The Habits screen on a phone (OpenSpec change habits-complete, design D1 to D3): the
// phone header with New habit in the bar and the day's progress, the day strip, then
// one row per habit: a ring under the thumb that checks in (or takes back) the chosen
// day, the title on up to two lines with the anchor and the measure, and the week as
// small marks. A hold opens the row's actions as a sheet; the title opens the habit's
// page, which is the shared one. Built on the desktop screen's model, so both group,
// order and count alike; everything it writes is the desktop screen's write.
import { useEffect, useMemo, useRef, useState } from 'react'
import { addDaysISO } from '../../lib/dates'
import { dayProgress, dayStateOf } from '../../lib/habitDay'
import { dayKey, editableDay, habitGoal, habitStats, habitTarget, isAvoidHabit, measureUnit, shownState, type DayCell, type HabitOptions } from '../../lib/habits'
import { hasInstances } from '../../lib/habitTimes'
import { useHabitsEnabled } from '../../lib/habitPrefs'
import { targetThread } from '../../lib/habitTargets'
import { navigate } from '../../app/router'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { Button, EmptyState, Icon, IconButton, ListGroupHeader, PageBody, PageHeader, type HueName } from '../../ui'
import { act } from '../../app/actionError'
import { ActionMenu, AmountHost, cardMeasureText, CheeringSection, DayMark, DoneToday, Thread, HabitTile, tileTitle, TrendChange, useDoneSplit, CheckInNote, DayNoteHost, DayStrip, GraduatedGroup, GROUP_TITLE, HabitPage, HabitsOff, InvitationsSection, PartnerPage, STARTERS, TargetBar, TogetherSection, checkInInstanceWithUndo, checkInItems, checkStateOf, habitMoveItems, type HabitPlace, onCheck, openDayNote, openHabit, openHabitForm, openSetAmount, pickDay, progressText, threadDaysOf, togetherIds, useHabitsModel, usePartners, useInstancesView, type ActionItem, type CheckState, type InstancesView } from '../../app/habits/shared'
import { holdForRow } from '../../app/task-list/rowHold'
import { useToday } from '../../app/useViews'
import { habitTrends } from '../../lib/trends'
import { noteDatesOf } from '../../lib/habitNotes'

/** A past day's choices (habits-home D6): its state, Clear and Note, as the thread's day menu offers them. */
function pastItems(series: Task, day: DayCell | undefined): ActionItem[] {
  if (!day) return []
  const date = dayKey(day)
  if (!date) return []
  const { state } = day
  const pick = (c: 'done' | 'tiny' | 'skipped' | 'failed' | 'slipped' | 'clear') => act(pickDay(series.id, date, c))
  const check = (id: 'done' | 'tiny' | 'skipped' | 'failed' | 'slipped', label: string): ActionItem => ({ kind: 'check', id, label, checked: state === id, onSelect: () => pick(id) })
  if (isAvoidHabit(series)) {
    return [
      check('slipped', t('Slipped')), check('skipped', t('Skipped')),
      ...(state === 'slipped' || state === 'skipped' ? [{ kind: 'action' as const, id: 'clear', label: t('Clear'), icon: 'x' as const, onSelect: () => pick('clear') }] : []),
      { kind: 'action', id: 'note', label: t('Note…'), icon: 'pencil', onSelect: () => openDayNote(series.id, day) },
    ]
  }
  return [
    check('done', t('Done')), check('tiny', t('Tiny version')), check('skipped', t('Skipped')), check('failed', t('Failed')),
    ...(state !== 'missed' && state !== 'rest' && state !== 'pending' && state !== 'upcoming' ? [{ kind: 'action' as const, id: 'clear', label: t('Clear', { context: 'value' }), icon: 'x' as const, onSelect: () => pick('clear') }] : []),
    ...(habitGoal(series) > 0 ? [{ kind: 'action' as const, id: 'set', label: t('Set amount…'), icon: 'pencil' as const, onSelect: () => openSetAmount(series.id, date) }] : []),
    { kind: 'action', id: 'note', label: t('Note…'), icon: 'pencil', onSelect: () => openDayNote(series.id, day) },
  ]
}

function PhoneHabitRow({ series, rows, day, today, opts, hue, place, instances }: { series: Task; rows: readonly Task[]; day: string; today: string; opts: HabitOptions; hue: HueName; place?: HabitPlace; instances: InstancesView }) {
  const [menu, setMenu] = useState(false)
  const row = useRef<HTMLLIElement>(null)
  const title = series.title || t('Untitled')
  const past = day !== today
  // A habit made of instances (habit-times D6): a partly done day fills by its share; today's ring and menu act on the next instance.
  const days = useMemo(() => threadDaysOf(series, rows, today, opts, instances), [series, rows, today, opts, instances])
  const stats = useMemo(() => habitStats(series, rows, today, opts), [series, rows, today, opts])
  const check: CheckState = checkStateOf(series, rows, today, opts)
  // Today's next instance only when the habit is due today; one due later checks in early, as before.
  const next = check === 'due' && hasInstances(series, instances.timesOf(series))
  const selected = days.find((d) => d.date === day)
  // As the day reads (overdue-habit-past-days): an overdue habit's open day reads missed, its today due.
  const state = shownState({ date: day, state: selected?.state ?? 'blank' }, today)
  const goal = habitGoal(series)
  const amount = past ? selected?.amount : stats?.amount
  const kept = state === 'done' || state === 'tiny'
  const part = selected?.share
  const share = goal > 0 ? Math.min(1, (amount ?? 0) / goal) : part && !kept ? part.done / part.total : undefined
  const bar = habitTarget(series) ? targetThread(series, rows, today, opts) : null
  // Today: check in or take back, as the desktop button does (D3). An earlier day: kept is cleared, anything else is done; an amount opens Set amount.
  const avoid = isAvoidHabit(series)
  const tap = () => {
    if (!past) return act(next ? checkInInstanceWithUndo(series.id, null) : onCheck(series, check, today))
    if (goal > 0) return openSetAmount(series.id, day)
    const key = selected && dayKey(selected)
    if (!key) return
    if (avoid) return act(pickDay(series.id, key, kept ? 'slipped' : 'clear'))
    act(pickDay(series.id, key, kept ? 'clear' : 'done'))
  }
  const items: ActionItem[] = [
    ...(past ? pastItems(series, selected) : checkInItems(series, check, today, { instances: next })),
    { kind: 'action', id: 'open', label: t('Open'), icon: 'panel-right', onSelect: () => openHabit(series.id) },
    { kind: 'action', id: 'edit', label: t('Edit…'), icon: 'pencil', onSelect: () => openHabitForm({ taskId: series.id }) },
  ]
  // Move up and Move down within the part, on today's list (habit-own-order D3).
  const moves = past ? [] : habitMoveItems(series.id, place, false)
  const measure = cardMeasureText(stats, series.habit_unit)
  const facts = [series.habit_anchor, measure].filter(Boolean).join(' · ')
  const notes = useMemo(() => noteDatesOf(series, rows), [series, rows])
  const streak = stats?.current ?? 0
  // The week's change, on today's list only (fork: habit-goal-trends).
  const trend = day === today ? habitTrends(series, rows, today, opts).week : null
  return (
    <li ref={row} data-hue={hue} data-phone-habit={series.id} data-habit-row={series.id} className="surface-card relative min-w-0 rounded-card"
      onPointerDown={(e) => holdForRow(e, undefined, () => setMenu(true))}>
      {/* A card (fork: habits-cards): the icon tile, the title with its streak and measure, today's big ring at the end. */}
      <div className="flex min-w-0 items-center gap-3 ps-3">
      <HabitTile series={series} />
      <button type="button" onClick={() => openHabit(series.id)} data-habit-open
        className="press-selected flex min-h-16 min-w-0 flex-1 flex-col justify-center py-2.5 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus">
        <span data-habit-title className={`line-clamp-2 text-prose font-medium ${past && !editableDay({ date: day, state }, today, !!habitTarget(series)) ? 'text-muted' : 'text-strong'}`}>{tileTitle(series, t('Untitled'))}</span>
        <span className="mt-0.5 flex min-w-0 items-center gap-2 text-meta">
          <span className={`flex shrink-0 items-center gap-0.5 tabular-nums ${streak > 0 ? 'font-semibold text-hue-solid' : 'text-faint'}`} data-phone-streak={streak}>
            <Icon name="flame" size="xs" />{streak}
          </span>
          {/* The week as small dots, a target's period as its bar (fork: habits-cards). */}
          {!past && !bar && <span className="shrink-0" data-phone-week><Thread days={days} today={today} notes={notes} goal={goal || undefined} unit={series.habit_unit} step={10} /></span>}
          {facts && <span className={`truncate ${stats?.backOnTrack ? 'text-hue' : 'text-muted'}`} data-habit-measure>{facts}</span>}
          {trend && <TrendChange trend={trend} span="week" />}
        </span>
        {/* A target's period bar is wider than the line beside the streak: its own row (fork: habits-cards). */}
        {!past && bar && <span className="mt-1 min-w-0 max-w-full overflow-hidden" data-phone-week><TargetBar thread={bar} /></span>}
      </button>
      <button type="button" onClick={tap} data-check-in={series.id} data-kept={kept || undefined} data-later={!past && check === 'later' || undefined}
        disabled={avoid && (!selected || !editableDay(selected, today))} aria-label={avoid ? (kept ? t('Log slip for {title}', { title }) : state === 'slipped' ? t('Clear slip for {title}', { title }) : `${t('Clear')}: ${title}`) : t('Check in {title}', { title })} aria-pressed={goal > 0 ? undefined : kept}
        className="press-selected flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-clip-content p-2 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-focus">
        <DayMark state={state} later={!past && check === 'later'} share={share} size="xl" />
      </button>
      {/* The hold's menu, also a button for a keyboard or a screen reader (the hold is touch only). */}
      <ActionMenu label={t('More ways to check in {title}', { title })} title={title} open={menu} onOpenChange={setMenu} anchor={row} groups={[{ items }, { items: moves }].filter((g) => g.items.length > 0)}
        trigger={<span className="sr-only">{t('More ways to check in {title}', { title })}</span>} triggerClassName="sr-only" />
      </div>
      {/* "How did it go?" under the card after a check-in (habit-notes D2). */}
      {!past && <CheckInNote seriesId={series.id} title={title} measure={measureUnit(series)} className="ps-16 pe-3 pb-2" />}
    </li>
  )
}

export function PhoneHabits({ id, partner }: { id?: string; partner?: string }) {
  const on = useHabitsEnabled()
  const today = useToday()
  const [chosen, setChosen] = useState(today)
  // The strip returns to today when the day changes (D2).
  useEffect(() => { setChosen(today) }, [today])
  const day = chosen > today ? today : chosen
  const model = useHabitsModel(day, today)
  const instances = useInstancesView(model.open)
  const strip = useMemo(() => Array.from({ length: 7 }, (_, i) => addDaysISO(today, i - 6)), [today])
  const progress = useMemo(() => new Map(strip.map((d) => [d, dayProgress(model.open, model.rowsOf, d, today, model.opts)])), [strip, model.open, model.rowsOf, today, model.opts])
  // Habits done or skipped today wait in a folded group (fork: habits-done-today).
  const split = useDoneSplit(model.groups, model.open, model.rowsOf, today, model.opts, id ?? null)
  const views = usePartners() ?? []
  if (partner) return <PartnerPage key={partner} id={partner} />
  if (!on) return model.loaded ? <HabitsOff /> : null
  if (id) return <HabitPage key={id} id={id} />
  const past = day !== today
  // The cards of habits done together show today; an earlier day lists them as rows (habit-partners).
  const together = togetherIds(views, model.open)
  // An earlier day lists the habits with that day in their history (D2).
  const groups = past
    ? model.groups.map((g) => ({ ...g, items: g.items.filter((x) => editableDay({ date: day, state: dayStateOf(x, model.rowsOf(x), day, today, model.opts) }, today, !!habitTarget(x))) })).filter((g) => g.items.length > 0)
    : split.groups.map((g) => ({ ...g, items: g.items.filter((x) => !together.has(x.id)) })).filter((g) => g.items.length > 0)
  return (
    <PageBody width="form" data-habits-page data-phone-habits>
      <PageHeader title={t('Habits')} help="habits" meta={progressText(model.progress, !past)} barActions
        actions={(
          <>
            <IconButton icon="activity" label={t('Activities')} onClick={() => navigate({ view: 'habits', tab: 'activities' })} className="touch-target" data-open-activities />
          </>
        )} />
      {model.count > 0 && <DayStrip days={strip} chosen={day} today={today} progressOf={(d) => progress.get(d) ?? { kept: 0, due: 0 }} onChoose={setChosen} />}
      {model.count === 0 && model.graduated.length === 0 && views.length === 0 && (
        <EmptyState title={t('Start with something small')}
          control={(
            <div className="flex flex-wrap justify-center gap-2" data-habit-starters>
              {STARTERS.map((s) => <Button key={s()} size="sm" variant="secondary" onClick={() => openHabitForm({ title: s() })}>{s()}</Button>)}
            </div>
          )} />
      )}
      {!past && <InvitationsSection views={views} />}
      {!past && <TogetherSection views={views} together={together} rowsOf={model.rowsOf} hue={model.hue} today={today} opts={model.opts} />}
      {groups.map(({ g, items }) => (
        <section key={g} aria-label={GROUP_TITLE[g]()} data-habit-group={g} className="mb-3">
          <ListGroupHeader title={GROUP_TITLE[g]()} />
          <ul className="space-y-2">
            {items.map((x) => (
              <PhoneHabitRow key={x.id} series={x} rows={model.rowsOf(x)} day={day} today={today} opts={model.opts} hue={model.hue(x)} instances={instances}
                place={{ part: items.map((y) => y.id), move: model.move }} />
            ))}
          </ul>
        </section>
      ))}
      {!past && (['done', 'settled'] as const).map((kind) => (
        <DoneToday key={kind} kind={kind} habits={kind === 'done' ? split.done : split.settled} className="mb-3" listClassName="space-y-2">
          {(x) => <PhoneHabitRow key={x.id} series={x} rows={model.rowsOf(x)} day={day} today={today} opts={model.opts} hue={model.hue(x)} instances={instances} />}
        </DoneToday>
      ))}
      {!past && <CheeringSection views={views} />}
      {!past && <GraduatedGroup habits={model.graduated} rowsOf={model.rowsOf} hue={model.hue} />}
      <DayNoteHost />
      <AmountHost />
    </PageBody>
  )
}
