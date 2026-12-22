// A habit a slot holds keeps its block's menu (fork: slot-dialog): Shift+F10, the menu key or a
// right-click on its row in the grid, the dialog or the phone agenda offers Put in / Take out of a
// slot, Move to… and Skip, as on its own block.
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'
import type { CalendarTask, SlotHabit } from '../../lib/calendarDays'
import type { Projection } from '../../lib/occurrences'
import { t } from '../../lib/i18n'
import { act } from '../actionError'
import { useHabitBlockMenu } from './habitBlock'
import { openProjection, useProjectionMenu } from './projections'

/** What a slot's habit row shows and does: done or skipped, its check-in (null when it takes none), its title and opening it. */
export function slotHabitRow(h: SlotHabit, onOpen: (id: string) => void) {
  const p = h.kind === 'projection' ? h.projection : null
  const task = h.kind === 'task' ? h.task : null
  const done = p ? !!p.done : !!task?.completed_at && !task.skipped
  const skipped = p ? !!p.skipped : !!task?.skipped
  // Today's series task, or one of today's instances still pending.
  const check = task ? (task.habit && !task.completed_at ? () => act(import('../habits/habitUndo').then((m) => m.checkInWithUndo(task.id, false))) : null)
    : p?.instance && p.actionable && !done && !skipped ? () => act(import('../habits/habitUndo').then((m) => m.checkInInstanceWithUndo(p.instance!.seriesId, p.instance!.time))) : null
  const title = (p ? p.title : task?.title) || t('Untitled')
  const open = () => (p ? openProjection(p) : onOpen(task!.series_id ?? task!.id))
  return { p, task, done, skipped, check, title, open }
}

export interface SlotHabitMenuHandlers { onContextMenu?: (e: MouseEvent) => void; onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void }

export function SlotHabitMenu({ h, children }: { h: SlotHabit; children: (on: SlotHabitMenuHandlers) => ReactNode }) {
  return h.kind === 'task' ? <TaskMenu task={h.task}>{children}</TaskMenu> : <ProjectionMenu p={h.projection}>{children}</ProjectionMenu>
}

function TaskMenu({ task, children }: { task: CalendarTask; children: (on: SlotHabitMenuHandlers) => ReactNode }) {
  const { handlers, menu } = useHabitBlockMenu(task, task.placement)
  return <>{children(handlers ? { onContextMenu: handlers.onContextMenu, onKeyDown: handlers.onKeyDown } : {})}{menu}</>
}

function ProjectionMenu({ p, children }: { p: Projection; children: (on: SlotHabitMenuHandlers) => ReactNode }) {
  const { handlers, menu } = useProjectionMenu(p)
  return <>{children({ onContextMenu: handlers.onContextMenu, onKeyDown: handlers.onKeyDown })}{menu}</>
}
