// Today as one day (fork: today-timeline): the rows that are not tasks. A timed calendar
// event is a read-only row at its start, the agenda's line (TimedEvent), opening its popover.
// A habit with a time or a part of the day of its own is a row with its check-in mark, the
// strip's behaviour (TodayStrip's HabitCard): the mark checks in, or adds a step to an amount;
// the title opens the habit. Neither takes part in selection, drags, order or counts.
import { formatTime as formatWallTime } from '../../lib/dates'
import { habitGoal, habitStep } from '../../lib/habits'
import { t } from '../../lib/i18n'
import type { DayEntry } from '../../lib/dayTimeline'
import type { CalendarSubscription, Task } from '../../lib/types'
import { act } from '../actionError'
import { TimedEvent } from '../calendar/TodayAgenda'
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

export default function DayEntryRow({ entry, ctx }: { entry: DayEntry; ctx: DayEntryContext }) {
  if (entry.kind === 'event') {
    const b = entry.block
    return (
      <li data-day-entry="event" data-entry-key={entry.key} className="px-1 py-0.5">
        <TimedEvent b={b} sub={ctx.subMap.get(b.event.subscriptionId)} zone={ctx.zone} past={b.end <= ctx.now} />
      </li>
    )
  }
  return <HabitEntryRow entryKey={entry.key} task={entry.task} kept={entry.kept} time={entry.time} hue={habitHue(entry.task, ctx.projectColor(entry.task.project_id))} />
}

function HabitEntryRow({ entryKey, task, kept, time, hue }: { entryKey: string; task: Task; kept: boolean; time: string | null; hue: string }) {
  const title = task.title || t('Untitled')
  const amount = habitGoal(task) > 0
  return (
    // A task row's anatomy (TaskRow): the lead slot, the 20 px circle, the time column, then the
    // title, so a habit's mark, time and title line up with the tasks around it.
    <li data-day-entry="habit" data-entry-key={entryKey} data-kept={kept || undefined} data-hue={hue}
      className="flex min-h-10 items-center gap-2 px-2 py-1">
      <span className="row-lead flex h-5" aria-hidden />
      <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
        <button type="button" aria-label={amount ? addStepName(habitStep(task), task.habit_unit, title) : t('Check in {title}', { title })}
          aria-pressed={amount ? undefined : kept} data-entry-check
          onClick={() => act(kept && !amount ? uncheckWithUndo(task.id) : checkInWithUndo(task.id, false))}
          className="touch-target flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
          <DayMark state={kept ? 'done' : 'pending'} later={false} size="sm" />
        </button>
      </span>
      <span data-row-time className="flex h-5 w-(--row-time-w) shrink-0 items-center text-meta text-muted tabular-nums">{time ? formatWallTime(time) : null}</span>
      <button type="button" onClick={() => navigate({ view: 'habits', id: task.id })} data-entry-open
        className={`min-w-0 truncate rounded-control text-start text-body ${kept ? 'text-muted' : 'text-default'} focus-visible:outline-2 focus-visible:outline-focus`}>
        {title}
      </button>
    </li>
  )
}
