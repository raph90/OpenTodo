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
import { Suspense, use, useState, type ReactNode } from 'react'
import { GroupBarContext, Icon, ToneText } from '../../ui'
import { ProjectMark } from '../ProjectMark'
import { rowIndent } from '../TaskRow'
import { act } from '../actionError'
import { TimedEvent } from '../calendar/TodayAgenda'
import { DayMark } from '../habits/DayMark'
import { addStepName, habitHue } from '../habits/habitText'
import { checkInInstanceWithUndo, checkInWithUndo, uncheckWithUndo } from '../habits/habitUndo'
import { navigate } from '../router'
import { useToday } from '../useViews'
import { dragInstance } from '../task-list/slotDrop'
import { lazy } from '../../lib/lazy'

// An instance row's menu (right-click, Shift+F10 or the menu key, a finger's long press), loaded on first use:
// the single-pointer way to do what its drag does, and the rest of the calendar block's menu (habit-times D4).
const HabitBlockMenu = lazy(() => import('../calendar/habitBlockMenu'))

// The slot row loads on its own, so a day without slots loads what it did (fork: today-slot-rows).
const SlotEntryRow = lazy(() => import('./SlotEntryRow').then((m) => ({ default: m.SlotEntryRow })))

export interface DayEntryContext {
  subMap: ReadonlyMap<string, CalendarSubscription>
  zone?: string
  /** Minutes past midnight now, to dim an event that ended. */
  now: number
  /** A habit's project: its colour gives the hue, as the strip does; its name and mark the row's project cell. */
  projectOf: (projectId: string | null | undefined) => Project | undefined
  /** The list's unused slots (sidebar-brand-and-row-grid D2), so a habit row's columns are as wide as its tasks'. */
  slotsOff?: string
  /** The list's view, which keys a slot row's fold (fork: today-slot-rows D4). */
  view: string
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
  if (entry.kind === 'slot') return <Suspense fallback={null}><SlotEntryRow entryKey={entry.key} view={entry.view} time={entry.time} end={entry.end} listView={ctx.view} separator={separator} /></Suspense>
  const project = ctx.projectOf(entry.task.project_id)
  return <HabitEntryRow entryKey={entry.key} task={entry.task} kept={entry.kept} time={entry.time} instanceTime={entry.instanceTime} hue={habitHue(entry.task, project?.color ?? null)} project={project} separator={separator} slotsOff={ctx.slotsOff} slot={entry.slot} />
}

/** PhoneRow's indent for one level (its INDENT_REM), as a slot's tasks have; only Shell imports the phone UI. */
const PHONE_INDENT = '1.5rem'

function HabitEntryRow({ entryKey, task, kept, time, instanceTime, hue, project, separator, slotsOff = '', slot }: { entryKey: string; task: Task; kept: boolean; time: string | null; instanceTime?: string; hue: string; project?: Project; separator: boolean; slotsOff?: string; slot?: string }) {
  const title = task.title || t('Untitled')
  const inSlot = !!slot
  // An instance's row drags onto a slot's row, or out of its slot (habit-times D4); its menu does the same without a drag.
  const today = useToday()
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null)
  const menuHandlers = instanceTime ? {
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); setMenuAt({ x: e.clientX, y: e.clientY }) },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (!((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu')) return
      e.preventDefault()
      const r = e.currentTarget.getBoundingClientRect()
      setMenuAt({ x: r.left, y: r.bottom })
    },
  } : {}
  // Only an instance's row drags: a plain habit row carries no drag id (the literal above is what the audit reads).
  const plain = instanceTime ? {} : { 'data-drag-id': undefined }
  const menu = menuAt && instanceTime
    ? <Suspense fallback={null}><HabitBlockMenu task={task} instance={{ seriesId: task.id, date: today, time: instanceTime, state: 'pending' }} at={instanceTime} x={menuAt.x} y={menuAt.y} onClose={() => setMenuAt(null)} /></Suspense>
    : null
  const drag = instanceTime ? (e: React.PointerEvent) => dragInstance(e, entryKey, title, slot ?? null, (x, y) => setMenuAt({ x, y })) : undefined
  const amount = habitGoal(task) > 0
  const estimate = task.estimate_minutes ? formatMinutes(task.estimate_minutes) : null
  // The list's slot widths, less the slots this habit fills: its project and estimate never collapse to 0 (fork: habit-row-column).
  const off = slotsOff.split(' ').filter((x) => x && !(x === 'project' && project) && !(x === 'estimate' && estimate))
  // An instance's row checks in that instance, by its set time (habit-times D6); only pending ones are rows.
  const check = () => act(instanceTime ? checkInInstanceWithUndo(task.id, instanceTime) : kept && !amount ? uncheckWithUndo(task.id) : checkInWithUndo(task.id, false))
  const checkName = amount ? addStepName(habitStep(task), task.habit_unit, title) : t('Check in {title}', { title })
  // The phone screens draw their task rows as PhoneRow (no GroupBarContext bar): the habit row is one too (fork: habit-phone-row).
  if (!use(GroupBarContext)) {
    const facts: { id: string; node: ReactNode }[] = []
    if (time) facts.push({ id: 'time', node: formatWallTime(time) })
    if (project) facts.push({ id: 'project', node: <>{project.color && <ProjectMark project={project} size="xs" />}{project.name}</> })
    if (estimate) facts.push({ id: 'estimate', node: <><Icon name="clock" size="xs" />{estimate}</> })
    return (
      // PhoneRow's anatomy (phone/components/PhoneRow.tsx), so the row joins the list's card and its hairlines;
      // [data-phone-row] carries no task id, so selection and drags never meet it.
      <li data-drag-id="habit-instance-row" data-day-entry="habit" data-entry-key={entryKey} data-kept={kept || undefined} data-hue={hue} data-phone-row={entryKey}
        data-in-slot={inSlot ? '' : undefined} style={inSlot ? { paddingInlineStart: PHONE_INDENT } : undefined} onPointerDown={drag} {...menuHandlers} {...plain}
        className="relative flex min-w-0 items-start bg-surface">
        <button type="button" aria-label={checkName} aria-pressed={amount ? undefined : kept} data-entry-check onClick={check}
          className="press-selected flex h-(--phone-row) w-12 shrink-0 items-center justify-center rounded-full bg-clip-content px-2 py-(--phone-row-pad) focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-focus">
          <DayMark state={kept ? 'done' : 'pending'} later={false} size="md" />
        </button>
        <button type="button" onClick={() => navigate({ view: 'habits', id: task.id })} data-entry-open
          className="press-selected flex min-h-(--phone-row)! min-w-0 flex-1 flex-col justify-center py-2 pe-4 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus">
          <span data-row-title className={`line-clamp-2 text-prose ${kept ? 'text-muted' : 'text-strong'}`}>{title}</span>
          {facts.length > 0 && (
            <span className="mt-0.5 flex min-w-0 items-center gap-x-2 text-meta text-muted" data-phone-facts>
              {facts.map((f) => <span key={f.id} data-fact={f.id} className={`inline-flex min-w-0 items-center gap-1 ${f.id === 'project' ? 'shrink truncate' : 'shrink-0'}`}>{f.node}</span>)}
            </span>
          )}
        </button>
        {menu}
      </li>
    )
  }
  return (
    // A task row's anatomy and slots (TaskRow): the divider on the lead slot, the 20 px circle, the
    // time column, the title, then the project and estimate in the list's columns (fork: habit-row-chrome).
    <li data-drag-id="habit-instance-row" data-day-entry="habit" data-entry-key={entryKey} data-kept={kept || undefined} data-hue={hue}
      data-task-group-separator={separator ? '' : undefined} data-in-slot={inSlot ? '' : undefined}
      style={inSlot ? { paddingInlineStart: rowIndent(1) } : undefined} onPointerDown={drag} {...menuHandlers} {...plain}
      className="group row-pad relative flex items-start gap-2 rounded-control px-2 @container/row">
      <span className="row-lead flex h-5" data-leading-slot aria-hidden />
      <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
        <button type="button" aria-label={checkName}
          aria-pressed={amount ? undefined : kept} data-entry-check
          onClick={check}
          className="touch-target flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
          <DayMark state={kept ? 'done' : 'pending'} later={false} size="sm" />
        </button>
      </span>
      {time && <span data-row-time className="flex h-5 w-(--row-time-w) shrink-0 items-center text-meta text-muted tabular-nums">{formatWallTime(time)}</span>}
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
      {!off.includes('origin') && <span data-row-trailing="" className="ms-auto flex h-5 min-w-0 items-center justify-end gap-2" />}
      {menu}
    </li>
  )
}
