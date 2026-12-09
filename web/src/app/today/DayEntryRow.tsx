// Today as one day (fork: today-timeline): the rows that are not tasks. A timed calendar
// event is a read-only row at its start, the agenda's line (TimedEvent), opening its popover.
// A habit with a time or a part of the day of its own is a row with its check-in mark, the
// strip's behaviour (TodayStrip's HabitCard): the mark checks in, or adds a step to an amount;
// the title opens the habit. Neither takes part in selection, drags, order or counts.
import { useCallback, useMemo } from 'react'
import { formatTime as formatWallTime } from '../../lib/dates'
import { habitGoal, habitStep } from '../../lib/habits'
import { t } from '../../lib/i18n'
import type { DayEntry } from '../../lib/dayTimeline'
import type { CalendarSubscription, Project, Task } from '../../lib/types'
import { act } from '../actionError'
import { TimedEvent, type TodayCalendar } from '../calendar/TodayAgenda'
import { useNowMinutes } from '../calendar/useNowMinutes'
import { DayMark } from '../habits/DayMark'
import { addStepName, habitHue } from '../habits/habitText'
import { checkInWithUndo, uncheckWithUndo } from '../habits/habitUndo'
import { navigate } from '../router'

export interface DayEntryContext {
  subMap: ReadonlyMap<string, CalendarSubscription>
  zone?: string
  /** Minutes past midnight now, to dim an event that ended. */
  now: number
  /** A project's colour, for a habit's hue as the strip gives it. */
  projectColor: (projectId: string | null | undefined) => string | null
}

/** Today's entry renderer for the list (undefined on other lists): one keyed row per entry. */
export function useDayEntryRenderer(active: boolean, cal: TodayCalendar, zone: string | undefined, projects: readonly Project[]) {
  const now = useNowMinutes()
  const colours = useMemo(() => new Map(projects.map((p) => [p.id, p.color])), [projects])
  const ctx = useMemo((): DayEntryContext => ({ subMap: cal.subMap, zone, now, projectColor: (id) => (id ? colours.get(id) ?? null : null) }), [cal.subMap, zone, now, colours])
  const render = useCallback((entry: DayEntry) => <DayEntryRow key={entry.key} entry={entry} ctx={ctx} />, [ctx])
  return active ? render : undefined
}

export function DayEntryRow({ entry, ctx }: { entry: DayEntry; ctx: DayEntryContext }) {
  if (entry.kind === 'event') {
    const b = entry.block
    return (
      <li data-day-entry="event" data-entry-key={entry.key} className="px-1 py-0.5">
        <TimedEvent b={b} sub={ctx.subMap.get(b.event.subscriptionId)} zone={ctx.zone} past={b.end <= ctx.now} />
      </li>
    )
  }
  return <HabitEntryRow task={entry.task} kept={entry.kept} time={entry.time} hue={habitHue(entry.task, ctx.projectColor(entry.task.project_id))} />
}

function HabitEntryRow({ task, kept, time, hue }: { task: Task; kept: boolean; time: string | null; hue: string }) {
  const title = task.title || t('Untitled')
  const amount = habitGoal(task) > 0
  return (
    <li data-day-entry="habit" data-entry-key={`habit:${task.id}`} data-kept={kept || undefined} data-hue={hue}
      className="flex min-h-10 items-center gap-2 px-1 py-0.5">
      <button type="button" aria-label={amount ? addStepName(habitStep(task), task.habit_unit, title) : t('Check in {title}', { title })}
        aria-pressed={amount ? undefined : kept} data-entry-check
        onClick={() => act(kept && !amount ? uncheckWithUndo(task.id) : checkInWithUndo(task.id, false))}
        className="touch-target flex shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        <DayMark state={kept ? 'done' : 'pending'} later={false} />
      </button>
      {time && <span className="shrink-0 text-meta text-muted tabular-nums">{formatWallTime(time)}</span>}
      <button type="button" onClick={() => navigate({ view: 'habits', id: task.id })} data-entry-open
        className={`min-w-0 truncate rounded-control text-start text-body ${kept ? 'text-muted' : 'text-default'} focus-visible:outline-2 focus-visible:outline-focus`}>
        {title}
      </button>
    </li>
  )
}
