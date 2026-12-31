// The menu of a habit's own block on the calendar (fork: habit-calendar-menu): what
// its check button offers (Check in, the tiny version, Skip this day; an amount
// habit's Add, Subtract and Set amount), then Open and Move to… for the current
// occurrence alone. The block of one of today's instances (habit-times D6, D4) offers
// the same for that instance alone, Skip this instance, Move to… a time that day, and Put in / Take out of a slot of that day.
// Today's instance rows open it too (DayEntryRow), the non-drag way to join or leave a slot.
// Loaded on first use, so the calendar's first load carries none of it.
import { useRef, useState } from 'react'
import { t } from '../../lib/i18n'
import type { Projection } from '../../lib/occurrences'
import type { HabitPlacement } from '../../lib/calendarDays'
import { useMembershipMap, useSeriesRecords, useTask } from '../../lib/localData'
import { canEditTasks, roleOf } from '../../lib/sharing'
import { instanceId } from '../../lib/habitInstances'
import { isAvoidHabit } from '../../lib/habits'
import { hasInstances, normaliseTimes } from '../../lib/habitTimes'
import { addInstanceToSlot, slotName, takeInstanceOutOfSlot, useSlots } from '../../lib/slots'
import type { Task } from '../../lib/types'
import { Menu, MenuGroup, MenuItem, type ActionItem } from '../../ui'
import { act } from '../actionError'
import { checkInItems, checkStateOf } from '../habits/HabitRow'
import { checkInInstanceWithUndo, moveInstanceWithUndo, skipInstanceWithUndo } from '../habits/habitUndo'
import { openDayNote } from '../habits/dayNoteStore'
import { useHabitOptions } from '../habits/useHabitOptions'
import { setPanelTaskId } from '../panel'
import { useToday } from '../useViews'
import { actOnProjection, MoveOccurrenceDialog } from './occurrenceMenu'
import { runSlot } from './slotActions'
import { movePlacementWithUndo } from '../habits/HabitPlace'

type Instance = NonNullable<Projection['instance']>

/** A pending instance's ways: Check in, the tiny version and Skip this instance. */
function instanceItems(task: Task, i: Instance): ActionItem[] {
  if (i.state !== 'pending') return []
  return [
    { kind: 'action', id: 'done', label: t('Check in'), icon: 'check', onSelect: () => act(checkInInstanceWithUndo(task.id, i.time)) },
    { kind: 'action', id: 'tiny', label: task.habit_tiny ? t('Log the tiny version: {tiny}', { tiny: task.habit_tiny }) : t('Log the tiny version'), icon: 'circle', onSelect: () => act(checkInInstanceWithUndo(task.id, i.time, true)) },
    { kind: 'action', id: 'skip', label: t('Skip this instance'), icon: 'arrow-right', onSelect: () => act(skipInstanceWithUndo(task.id, i.time)) },
  ]
}

export default function HabitBlockMenu({ task, placement, instance, at, x, y, onClose, note = false, onTaskMenu, onOpen }: {
  task: Task
  /** Open, when its host opens it its own way (the slot dialog saves its note first). */
  onOpen?: () => void
  placement?: HabitPlacement
  /** Note… for today (a project's habit row, project-habit-rows follow-ups). */
  note?: boolean
  /** The task's own menu, from a project's habit row, whose task actions stay one step away. */
  onTaskMenu?: () => void
  /** One of today's instances, standing at `at` (habit-times D6). */
  instance?: Instance
  at?: string
  x: number
  y: number
  onClose: () => void
}) {
  const rows = useSeriesRecords(task.id)
  const opts = useHabitOptions()
  const today = useToday()
  const memberships = useMembershipMap()
  const slots = useSlots()
  const [moving, setMoving] = useState(false)
  // Move to… closes the menu as it opens the dialog: the close must not end both.
  const movingRef = useRef(false)
  const canAct = canEditTasks(roleOf(task.project_id, memberships))
  const state = checkStateOf(task, rows, today, opts)
  // The habit's own block of a habit made of instances (drawn while Show repeating occurrences is off)
  // acts on today's next instance, never the whole day at once (D3, D6); one due later checks in early, as before.
  const next = state === 'due' && hasInstances(task, normaliseTimes(task.habit_times ?? []))
  // The block of a later day (habit-skip-ahead): only Skip this day and Mark as failed, on that day's occurrence, never today.
  const day = placement?.date ?? task.due?.date
  const ahead = !instance && !note && !onTaskMenu && !!day && day > today
  const checks: ActionItem[] = !canAct || (ahead && isAvoidHabit(task)) ? [] : ahead
    ? [{ kind: 'action', id: 'skip', label: t('Skip this day'), icon: 'arrow-right', onSelect: () => act(actOnProjection(task.id, day, { kind: 'skip' })) },
      { kind: 'action', id: 'failed', label: t('Mark as failed'), icon: 'x', onSelect: () => act(actOnProjection(task.id, day, { kind: 'skip', failed: true })) }]
    : instance ? instanceItems(task, instance) : checkInItems(task, state, today, { instances: next })
  const due = task.due
  // A pending instance goes into one of its day's slots, or out of the one it is in, without a drag (habit-times D4).
  const key = instance ? instanceId(task.id, instance.date, instance.time) : ''
  const daySlots = canAct && instance?.state === 'pending' ? slots.filter((x) => !x.deleted_at && x.date === instance.date) : []
  const canMove = canAct && (instance ? instance.state === 'pending' : !!due)
  if (moving && canAct && placement) {
    return <MoveOccurrenceDialog p={{ ...placement, occurrence: placement.date }} onClose={onClose}
      onMoveTime={(to) => act(movePlacementWithUndo(placement, task.title, () => to))} />
  }
  if (moving && canAct && instance) {
    // The same day only (D4): the day is shown, not changed.
    return <MoveOccurrenceDialog p={{ seriesId: task.id, occurrence: instance.date, date: instance.date, time: at ?? instance.time }} onClose={onClose}
      onMoveTime={(to) => act(moveInstanceWithUndo(task.id, instance.time, to))} />
  }
  if (moving && canAct && due) {
    return <MoveOccurrenceDialog p={{ seriesId: task.id, occurrence: due.date, date: due.date, time: due.time }} onClose={onClose} />
  }
  return (
    // The hidden trigger sits at the pointer, so the panel opens there (as a projection's menu does).
    <Menu kind="menu" label={t('Habit actions')} trigger={<span className="sr-only" />} triggerClassName="sr-only"
      triggerProps={{ style: { /* physical: at the pointer */ position: 'fixed', left: x, top: y } }} align="start" width="sm:w-64" open
      onOpenChange={(open) => { if (!open && !movingRef.current) onClose() }}>
      <MenuGroup>
        {checks.map((c) => c.kind === 'action' && (
          <MenuItem key={c.id} label={c.label} icon={c.icon} data-occurrence-action={c.id} onSelect={c.onSelect} />
        ))}
        {note && canAct && <MenuItem label={t('Note…')} icon="pencil" data-occurrence-action="note" onSelect={() => openDayNote(task.id, today, 'today')} />}
        <MenuItem label={t('Open')} icon="panel-right" data-occurrence-action="open" onSelect={() => (onOpen ? onOpen() : setPanelTaskId(task.id))} />
        {daySlots.map((x) => x.task_ids.includes(key)
          ? <MenuItem key={x.id} label={t('Take out of {slot}', { slot: slotName(x) })} icon="arrow-left" data-occurrence-action="slot-out" onSelect={() => { void runSlot(takeInstanceOutOfSlot(x.id, key)) }} />
          : <MenuItem key={x.id} label={t('Put in {slot}', { slot: slotName(x) })} icon="arrow-right" data-occurrence-action="slot-in" onSelect={() => { void runSlot(addInstanceToSlot(x.id, task.id, instance!.time)) }} />)}
        {canMove && <MenuItem label={t('Move to…')} icon="calendar-days" data-occurrence-action="move" onSelect={() => { movingRef.current = true; setMoving(true) }} />}
        {onTaskMenu && <MenuItem label={t('Task actions…')} icon="ellipsis" data-occurrence-action="task-menu" onSelect={() => { movingRef.current = true; onClose(); setTimeout(onTaskMenu, 0) }} />}
      </MenuGroup>
    </Menu>
  )
}

/** The menu of one of today's instance blocks (a projection carrying `instance`): the habit's menu on that instance. */
export function InstanceBlockMenu({ p, x, y, onClose, onOpen }: { p: Projection; x: number; y: number; onClose: () => void; onOpen?: () => void }) {
  const task = useTask(p.seriesId)
  if (!task || !p.instance) return null
  return <HabitBlockMenu task={task} instance={p.instance} at={p.time} x={x} y={y} onClose={onClose} onOpen={onOpen} />
}
