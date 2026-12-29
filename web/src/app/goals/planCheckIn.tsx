// A habit's check-in on a plan (fork change goal-plan-check-ins): its day's mark as the
// habit's own screens draw it (done, tiny, skipped, failed, open), the word beside it,
// and its menu's Done, Tiny version, Skipped, Failed and Note…, shared by a goal's plan
// and the Plan tab. Each choice writes that day's record, as Habits does.
import { createContext, use, useMemo, type ReactNode } from 'react'
import { checkInMark, type CheckInMark, type PlanItem } from '../../lib/goalPlan'
import { setPlannedDay } from '../../lib/goalPlanActions'
import { isAvoidHabit } from '../../lib/habits'
import type { DayState } from '../../lib/habits'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import type { ActionItem } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { DayMark } from '../habits/DayMark'
import { dayMenuItems } from '../habits/DayMenu'
import { dayNote } from '../habits/dayNoteStore'
import { habitHue } from '../habits/habitText'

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
  const mark = series ? checkInMark(item.task, { habits: new Set([series.id]) }) : null
  return series && mark ? { mark, series } : null
}

/** The mark's state as the habit's screens draw it: an open check-in whose day has passed is missed. */
function dayState(c: CheckIn, item: PlanItem): DayState {
  if (c.mark !== 'open') return c.mark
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
    default: return t('Complete {title}', { title })
  }
}

/** The word beside a planned row: Failed, Skipped, Slipped, Away or Missed; null for none. */
export function PlanStatusWord({ item, checkIn }: { item: PlanItem; checkIn: CheckIn | null }) {
  if (item.status === 'excluded') return <span className="shrink-0 text-meta text-faint" data-plan-away>{t('Away')}</span>
  if (checkIn?.mark === 'failed') return <span className="shrink-0 text-meta text-danger" data-plan-failed>{t('Failed')}</span>
  if (checkIn?.mark === 'skipped') return <span className="shrink-0 text-meta text-muted" data-plan-skipped>{t('Skipped')}</span>
  if (checkIn?.mark === 'slipped') return <span className="shrink-0 text-meta text-muted" data-plan-slipped>{t('Slipped')}</span>
  if (item.status === 'missed') return <span className="shrink-0 text-meta text-danger" data-plan-missed>{t('Missed')}</span>
  return null
}

/** The check-in's day choices for its menu: Done, Tiny version, Skipped, Failed (or Slipped, Skipped) and Note…. */
export function checkInItems(c: CheckIn, item: PlanItem, today: string): ActionItem[] {
  const day = item.day ?? item.task.occurrence_date ?? today
  const pick = (choice: Parameters<typeof setPlannedDay>[1]) => act(setPlannedDay(item.task.id, choice, { today }).then((r) => {
    if (r) showUndoToast(r.label, r.entry?.id ?? null)
  }))
  const state = c.mark === 'open' ? 'pending' : c.mark
  return dayMenuItems({ state }, pick, () => dayNote.set({ seriesId: c.series.id, date: day, occurrenceDate: day }), undefined, isAvoidHabit(c.series))
}
