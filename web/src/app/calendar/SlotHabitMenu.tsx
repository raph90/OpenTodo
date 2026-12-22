// A habit a slot holds keeps its block's menu (fork: slot-dialog): Shift+F10, the menu key or a
// right-click on its row in the grid, the dialog or the phone agenda offers Put in / Take out of a
// slot, Move to… and Skip, as on its own block.
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'
import type { CalendarTask, SlotHabit } from '../../lib/calendarDays'
import type { Projection } from '../../lib/occurrences'
import { logicalToday } from '../../lib/dates'
import { canEditTasks, roleOf } from '../../lib/sharing'
import type { Membership } from '../../lib/types'
import { t } from '../../lib/i18n'
import { act } from '../actionError'
import { Icon } from '../../ui'
import { useHabitBlockMenu } from './habitBlock'
import { openProjection, useProjectionMenu } from './projections'

/** What a slot's habit row on `date` shows and does: done or skipped, its check-in (null when it takes none), its title and opening it. */
export function slotHabitRow(h: SlotHabit, onOpen: (id: string) => void, date?: string | null, memberships?: Map<string, Membership>) {
  const p = h.kind === 'projection' ? h.projection : null
  const task = h.kind === 'task' ? h.task : null
  const done = p ? !!p.done : !!task?.completed_at && !task.skipped
  const skipped = p ? !!p.skipped : !!task?.skipped
  // Today's series task, or one of today's instances still pending. The series task checks in
  // today's occurrence: only a row of today offers it.
  // A viewer of a shared habit reads its check-in, disabled (as on its block).
  const canAct = !task || !memberships || canEditTasks(roleOf(task.project_id, memberships))
  const check = task ? (task.habit && !task.completed_at && date === logicalToday() && canAct ? () => act(import('../habits/habitUndo').then((m) => m.checkInWithUndo(task.id, false))) : null)
    : p?.instance && p.actionable && !done && !skipped ? () => act(import('../habits/habitUndo').then((m) => m.checkInInstanceWithUndo(p.instance!.seriesId, p.instance!.time))) : null
  const title = (p ? p.title : task?.title) || t('Untitled')
  const open = () => (p ? openProjection(p) : onOpen(task!.series_id ?? task!.id))
  return { p, task, done, skipped, check, title, open }
}

export interface SlotHabitMenuHandlers {
  onContextMenu?: (e: MouseEvent) => void
  onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void
  /** A labelled button that opens the menu (touch has no right-click), or null when the habit has none. */
  button: ReactNode
}

/** `onOpen`: the menu's Open, when the host opens it its own way (the slot dialog saves its note first). */
export function SlotHabitMenu({ h, onOpen, children }: { h: SlotHabit; onOpen?: () => void; children: (on: SlotHabitMenuHandlers) => ReactNode }) {
  return h.kind === 'task' ? <TaskMenu h={h} task={h.task} onOpen={onOpen}>{children}</TaskMenu> : <ProjectionMenu h={h} p={h.projection} onOpen={onOpen}>{children}</ProjectionMenu>
}

function ActionsButton({ title, openAt }: { title: string; openAt: (x: number, y: number, from?: HTMLElement) => void }) {
  return (
    <button type="button" aria-label={t('Actions for {title}', { title })} data-slot-habit-actions
      className="touch-target inline-flex shrink-0 items-center justify-center rounded-chip text-muted outline-none hover:text-strong focus-visible:ring-2 focus-visible:ring-focus"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); openAt(r.left, r.bottom, e.currentTarget) }}>
      <Icon name="ellipsis" size="xs" />
    </button>
  )
}

function TaskMenu({ h, task, onOpen, children }: { h: SlotHabit; task: CalendarTask; onOpen?: () => void; children: (on: SlotHabitMenuHandlers) => ReactNode }) {
  const { handlers, menu } = useHabitBlockMenu(task, task.placement, onOpen)
  const title = slotHabitRow(h, () => {}).title
  return <>{children(handlers ? { onContextMenu: handlers.onContextMenu, onKeyDown: handlers.onKeyDown, button: <ActionsButton title={title} openAt={handlers.openAt} /> } : { button: null })}{menu}</>
}

function ProjectionMenu({ h, p, onOpen, children }: { h: SlotHabit; p: Projection; onOpen?: () => void; children: (on: SlotHabitMenuHandlers) => ReactNode }) {
  const { handlers, menu } = useProjectionMenu(p, undefined, onOpen)
  const title = slotHabitRow(h, () => {}).title
  return <>{children({ onContextMenu: handlers.onContextMenu, onKeyDown: handlers.onKeyDown, button: <ActionsButton title={title} openAt={handlers.openAt} /> })}{menu}</>
}
