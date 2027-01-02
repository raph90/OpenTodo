// A habit's check-in on a plan (fork change goal-plan-check-ins): its day's mark as the
// habit's own screens draw it (done, tiny, skipped, failed, open), the word beside it,
// and its menu's Done, Tiny version, Skipped, Failed and Note…, shared by a goal's plan
// and the Plan tab. Each choice writes that day's record, as Habits does.
import { createContext, use, useMemo, type ReactNode } from 'react'
import { checkInMark, type CheckInMark, type PlanItem } from '../../lib/goalPlan'
import { checkInWithActivities, recordWithActivities } from '../../lib/checkInActivities'
import { setLinkedDay, setPlannedDay } from '../../lib/goalPlanActions'
import { isAvoidHabit } from '../../lib/habits'
import type { DayState } from '../../lib/habits'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import type { ActionItem } from '../../ui'
import { act } from '../actionError'
import { DayMark } from '../habits/DayMark'
import { dayMenuItems } from '../habits/DayMenu'
import { dayNote } from '../habits/dayNoteStore'
import { undoKeepingActivities } from '../habits/habitUndo'
import { habitHue } from '../habits/habitText'
import { stripMarkdown } from '../../lib/noteSearch'

/** The habits a plan's check-ins belong to, by id: their colour and kind (build or avoid). */
const PlanHabits = createContext<ReadonlyMap<string, Task>>(new Map())

export function PlanHabitsProvider({ tasks, children }: { tasks: readonly Task[]; children: ReactNode }) {
  const habits = useMemo(() => new Map(tasks.filter((x) => x.habit && !x.series_id).map((x) => [x.id, x])), [tasks])
  return <PlanHabits value={habits}>{children}</PlanHabits>
}

export interface CheckIn { mark: CheckInMark; series: Task }

/** The item's check-in, or null when it is not a habit's (a task, an activity). */
export function useCheckIn(item: PlanItem): CheckIn | null {
  const habits = use(PlanHabits)
  const series = item.task.series_id ? habits.get(item.task.series_id) : undefined
  const mark = series ? checkInMark(item.task, { habits: new Set([series.id]), avoid: new Set(isAvoidHabit(series) ? [series.id] : []) }) : null
  return series && mark ? { mark, series } : null
}

/** The mark's state as the habit's screens draw it: an open check-in whose day has passed is missed. */
function dayState(c: CheckIn, item: PlanItem): DayState {
  if (c.mark !== 'open') return c.mark
  if (item.status === 'kept') return 'done'
  return item.status === 'missed' ? 'missed' : 'pending'
}

/** The check-in's mark in the place of a task's tick, in the habit's colour. */
export function CheckInMarkView({ checkIn, item }: { checkIn: CheckIn; item: PlanItem }) {
  return <span data-hue={habitHue(checkIn.series)} data-plan-mark={checkIn.mark}><DayMark state={dayState(checkIn, item)} later={false} size="sm" /></span>
}

/** What the tick's button says for a check-in: "Gym: failed". */
export function checkInLabel(c: CheckIn, title: string): string {
  switch (c.mark) {
    case 'done': return t('{title}: done', { title })
    case 'tiny': return t('{title}: tiny version', { title })
    case 'skipped': return t('{title}: skipped', { title })
    case 'failed': return t('{title}: failed', { title })
    case 'slipped': return t('{title}: slipped', { title })
    default: return isAvoidHabit(c.series) ? t('Log slip for {title}', { title }) : t('Complete {title}', { title })
  }
}

/**
 * What the row's mark shows, for a screen reader only: the mark says it on screen, as on
 * Habits, with no word beside the row (goal-plan-check-ins). A check-in's tick names a logged day; an open one whose day has passed reads Missed here.
 */
export function PlanStatusWord({ item, checkIn }: { item: PlanItem; checkIn: CheckIn | null }) {
  const word = item.status === 'excluded' ? (checkIn && isAvoidHabit(checkIn.series) ? t('Skipped') : t('Away')) : item.status === 'missed' && (!checkIn || checkIn.mark === 'open') ? t('Missed') : null
  return word ? <span className="sr-only" data-plan-status-word>{word}</span> : null
}

const endsCheckIn = (choice: string) => choice === 'clear' || choice === 'skipped' || choice === 'failed' || choice === 'slipped'

/** The activities inside the item's check-in, read before it ends: a linked habit's day, or the planned record. */
export function checkInActivitiesOf(item: PlanItem, c: CheckIn, day: string) {
  return item.standIn ? checkInWithActivities(c.series.id, day) : recordWithActivities(item.task.id)
}

export function futureAvoid(c: CheckIn | null, item: PlanItem, today: string) {
  return !!c && isAvoidHabit(c.series) && (item.task.occurrence_date ?? item.day ?? today) > today
}

/** The check-in's day choices for its menu: Done, Tiny version, Skipped, Failed (or Slipped, Skipped) and Note…. */
export function checkInItems(c: CheckIn, item: PlanItem, today: string): ActionItem[] {
  // The day shown, and the record's own day for its note: a check-in moved on the Calendar keeps its occurrence date (PR 192 review).
  const day = item.day ?? item.task.occurrence_date ?? today
  const occurrence = item.task.occurrence_date ?? day
  // A linked habit's day without a record is written as Habits writes a day (goal-plan-linked-items).
  const write = (choice: Parameters<typeof setPlannedDay>[1]) => item.standIn ? setLinkedDay(c.series.id, day, choice, today) : setPlannedDay(item.task.id, choice, { today })
  // A check-in ended keeps its activities, and its toast offers to remove them (checkin-activities).
  const pick = (choice: Parameters<typeof setPlannedDay>[1]) => act((async () => {
    const tied = endsCheckIn(choice) ? await checkInActivitiesOf(item, c, day) : null
    const r = await write(choice)
    if (r) await undoKeepingActivities(r.label, r.entry?.id ?? null, tied)
  })())
  const state = c.mark === 'open' ? 'pending' : c.mark
  const items = dayMenuItems({ state }, pick, () => dayNote.set({ seriesId: c.series.id, date: day, occurrenceDate: occurrence, ...(item.standIn ? {} : { recordId: item.task.id }) }), undefined, isAvoidHabit(c.series))
  return futureAvoid(c, item, today) ? items.filter((i) => i.id === 'clear') : items
}

/**
 * The check-in's note as plain text, for its row (goal-plan-notes): the day's own note,
 * not the habit's description an older record copied (habit-notes D1). Null without one.
 */
export function checkInNote(c: CheckIn | null, task: Task): string | null {
  const note = task.description?.trim()
  if (!c || !note || note === c.series.description?.trim()) return null
  return stripMarkdown(note) || null
}

/** The note under the check-in's title, on one line. */
export function CheckInNoteLine({ note }: { note: string | null }) {
  return note ? <span className="block min-w-0 truncate text-meta text-muted" data-plan-checkin-note>{note}</span> : null
}

/**
 * A task's or activity's tick on a plan, with no word beside it: the accent tick when kept,
 * a grey tick when done after its day, a dashed red circle when its day passed open (PR 192 review).
 */
export function planTickTone(done: boolean, missed: boolean): string {
  if (done) return missed ? 'border-transparent bg-faint text-on-accent' : 'border-transparent bg-accent text-on-accent'
  return missed ? 'border-dashed border-danger text-transparent' : 'border-strong text-transparent'
}
