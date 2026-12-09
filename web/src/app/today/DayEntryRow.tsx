// Today as one day (fork: today-timeline): the rows that are not tasks. A timed calendar
// event is a read-only row at its start, the agenda's line (TimedEvent), opening its popover.
// A habit with a time or a part of the day of its own is a row with its check-in mark, the
// strip's behaviour (TodayStrip's HabitCard): the mark checks in, or adds a step to an amount;
// the title opens the habit. Neither takes part in selection, drags, order or counts.
import { formatTime as formatWallTime } from '../../lib/dates'
import { habitGoal, habitStep } from '../../lib/habits'
import { t } from '../../lib/i18n'
import type { DayEntry } from '../../lib/dayTimeline'
import { formatMinutes } from '../../lib/duration'
import type { CalendarSubscription, Project, Task } from '../../lib/types'
import { ToneText } from '../../ui'
import { ProjectMark } from '../ProjectMark'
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
  /** A habit's project: its colour gives the hue, as the strip does; its name and mark the row's project cell. */
  projectOf: (projectId: string | null | undefined) => Project | undefined
  /** The list's unused slots (sidebar-brand-and-row-grid D2), so a habit row's columns are as wide as its tasks'. */
  slotsOff?: string
}

export default function DayEntryRow({ entry, ctx, separator = false }: { entry: DayEntry; ctx: DayEntryContext; separator?: boolean }) {
  if (entry.kind === 'event') {
    const b = entry.block
    return (
      <li data-day-entry="event" data-entry-key={entry.key} className="px-1 py-0.5">
        <TimedEvent b={b} sub={ctx.subMap.get(b.event.subscriptionId)} zone={ctx.zone} past={b.end <= ctx.now} />
      </li>
    )
  }
  const project = ctx.projectOf(entry.task.project_id)
  return <HabitEntryRow entryKey={entry.key} task={entry.task} kept={entry.kept} time={entry.time} hue={habitHue(entry.task, project?.color ?? null)} project={project} separator={separator} slotsOff={ctx.slotsOff} />
}

function HabitEntryRow({ entryKey, task, kept, time, hue, project, separator, slotsOff = '' }: { entryKey: string; task: Task; kept: boolean; time: string | null; hue: string; project?: Project; separator: boolean; slotsOff?: string }) {
  const title = task.title || t('Untitled')
  const amount = habitGoal(task) > 0
  const estimate = task.estimate_minutes ? formatMinutes(task.estimate_minutes) : null
  // The list's slot widths, less the slots this habit fills: its project and estimate never collapse to 0 (fork: habit-row-column).
  const off = slotsOff.split(' ').filter((x) => x && !(x === 'project' && project) && !(x === 'estimate' && estimate))
  return (
    // A task row's anatomy and slots (TaskRow): the divider on the lead slot, the 20 px circle, the
    // time column, the title, then the project and estimate in the list's columns (fork: habit-row-chrome).
    <li data-day-entry="habit" data-entry-key={entryKey} data-kept={kept || undefined} data-hue={hue}
      data-task-group-separator={separator ? '' : undefined}
      className="group row-pad relative flex items-start gap-2 rounded-control px-2 @container/row">
      <span className="row-lead mt-0.5 flex h-5" data-leading-slot aria-hidden />
      <span className="relative mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center">
        <button type="button" aria-label={amount ? addStepName(habitStep(task), task.habit_unit, title) : t('Check in {title}', { title })}
          aria-pressed={amount ? undefined : kept} data-entry-check
          onClick={() => act(kept && !amount ? uncheckWithUndo(task.id) : checkInWithUndo(task.id, false))}
          className="touch-target flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
          <DayMark state={kept ? 'done' : 'pending'} later={false} size="sm" />
        </button>
      </span>
      <span data-row-time className="mt-px flex h-5 w-(--row-time-w) shrink-0 items-center text-meta text-muted tabular-nums">{time ? formatWallTime(time) : null}</span>
      <button type="button" onClick={() => navigate({ view: 'habits', id: task.id })} data-entry-open data-row-open
        className="flex min-w-0 flex-1 flex-col rounded-control text-start focus-visible:outline-2 focus-visible:outline-focus">
        <span className="flex min-w-0 items-baseline gap-2" data-row-head>
          <span className={`min-w-0 truncate text-body ${kept ? 'text-muted' : 'text-default'}`}>{title}</span>
        </span>
        {(project || estimate) && (
          <span className="mt-0.5 flex flex-wrap items-center gap-x-1 gap-y-0.5" data-row-meta="row">
            <span className="contents" data-row-props="project" data-slots-off={off.join(' ') || undefined}>
              {project && (
                <span data-row-cell="project" data-row-item="" data-project-mark={project.color ? '' : undefined} className="inline-flex min-w-0 items-center gap-1 text-meta text-muted">
                  {project.color && <ProjectMark project={project} size="xs" />}
                  {project.name}
                </span>
              )}
              {estimate && <span data-row-cell="estimate" data-row-item="" className="inline-flex min-w-0 items-center"><ToneText icon="clock" data-estimate="" label={t('Estimate {minutes}', { minutes: estimate })}>{estimate}</ToneText></span>}
            </span>
          </span>
        )}
      </button>
      {/* The trailing slot a task row keeps, so the column ends where theirs does (TaskRow's RowTrailing, list-alignment D4). */}
      {!off.includes('origin') && <span data-row-trailing="" className="ms-auto mt-0.5 flex h-5 min-w-0 items-center justify-end gap-2" />}
    </li>
  )
}
