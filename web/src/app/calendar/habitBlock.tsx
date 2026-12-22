// A habit's own block on the calendar (fork: habit-calendar-menu): its menu at a
// right-click, Shift+F10, the menu key or a finger's still long press (calendar-open-fixes);
// a tap or double-click opens the habit. A long press that moves drags.
import { Suspense, useRef, useState, type ReactNode } from 'react'
import { refocus } from './refocus'
import { lazy } from '../../lib/lazy'
import { resettable } from '../../lib/moduleState'
import type { Task } from '../../lib/types'
import type { HabitPlacement } from '../../lib/calendarDays'
import type { CalendarRowProps } from '../task-list/rowDraw'

const HabitBlockMenu = lazy(() => import('./habitBlockMenu'))

/** The delegated task menu cannot resolve the placement id on an agenda or overflow row. */
export function CalendarTaskItem({ task, placement, children }: { task?: Task; placement?: HabitPlacement; children: ReactNode }) {
  if (!task || !placement) return <li>{children}</li>
  return <PlacementItem task={task} placement={placement}>{children}</PlacementItem>
}

export function PlacementItem({ task, placement, children }: {
  task: Task
  placement: HabitPlacement
  children: ReactNode | ((props: NonNullable<CalendarRowProps['placement']>) => ReactNode)
}) {
  const { handlers, menu } = useHabitBlockMenu(task, placement)
  const events = { onContextMenu: handlers?.onContextMenu, onKeyDown: handlers?.onKeyDown }
  // The phone renderer supplies its own list item.
  if (typeof children === 'function') return <>{children({ id: placement.id, ...events })}{menu}</>
  return <li {...events}>{children}{menu}</li>
}

/** The gestures of a habit's block; none for another task or a completed habit. */
export function useHabitBlockMenu(task: Task, placement?: HabitPlacement, onOpen?: () => void) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const back = useRef<HTMLElement | null>(null)
  if (!task.habit || task.completed_at) return { handlers: null, menu: null }
  const handlers = {
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); setAt({ x: e.clientX, y: e.clientY }) },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (!((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu')) return
      e.preventDefault()
      e.stopPropagation()
      const r = e.currentTarget.getBoundingClientRect()
      // The element that had focus (a row's button), not the row the key bubbled to.
      back.current = e.target instanceof HTMLElement ? e.target : e.currentTarget
      setAt({ x: r.left, y: r.bottom })
    },
    /** A finger's still long press (stillHold) opens the menu where it lifts; `from`, the button that opened it, gets focus back. */
    openAt: (x: number, y: number, from?: HTMLElement) => { back.current = from ?? null; setAt({ x, y }) },
  }
  const menu = at ? <Suspense fallback={null}><HabitBlockMenu task={task} placement={placement} x={at.x} y={at.y} onClose={() => { setAt(null); refocus(back.current) }} onOpen={onOpen} /></Suspense> : null
  return { handlers, menu }
}

/** How long a finger rests on a block before its release is a long press, not a tap. */
const STILL_HOLD_MS = 450
const STILL_SLOP_PX = 8
let down: { id: number; x: number; y: number; at: number; moved: boolean } | null = null
resettable('calendar-habit-hold', () => { down = null })
// A finger that ever left the slop drags, even if it comes back; a cancelled gesture is no hold.
if (typeof window !== 'undefined') {
  window.addEventListener('pointermove', (e) => {
    if (down && e.pointerId === down.id && Math.hypot(e.clientX - down.x, e.clientY - down.y) > STILL_SLOP_PX) down.moved = true
  }, { capture: true, passive: true })
  window.addEventListener('pointercancel', (e) => { if (down && e.pointerId === down.id) down = null }, { capture: true, passive: true })
  // Another finger makes the gesture a pinch: no hold.
  window.addEventListener('pointerdown', (e) => { if (down && e.pointerType === 'touch' && e.pointerId !== down.id) down = null }, { capture: true, passive: true })
}

/** Notes a pointer down on a habit block, for stillHold. */
export function noteHold(e: React.PointerEvent): void {
  if (e.pointerType !== 'touch') return
  down = e.isPrimary ? { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, moved: false } : null
}

/** Whether a pointer up ends a finger's long press that did not move: a still hold, read as "show the menu". */
export function stillHold(e: React.PointerEvent): boolean {
  const d = down
  if (!d || e.pointerType !== 'touch' || d.id !== e.pointerId) return false
  down = null
  return !d.moved && e.timeStamp - d.at >= STILL_HOLD_MS
    && Math.hypot(e.clientX - d.x, e.clientY - d.y) <= STILL_SLOP_PX
}
