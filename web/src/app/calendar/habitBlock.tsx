// A habit's own block on the calendar (fork: habit-calendar-menu): its menu at a
// right-click, Shift+F10, the menu key or a finger's long press. A mouse or pen still
// drags the block; a finger's press opens the menu instead, as on a projection.
import { Suspense, useState } from 'react'
import { swallowNextClick } from '../../lib/dnd'
import { lazy } from '../../lib/lazy'
import type { Task } from '../../lib/types'
import { startHold } from './hold'

const HabitBlockMenu = lazy(() => import('./habitBlockMenu'))

/** The gestures of a habit's block; none for another task or a completed habit. */
export function useHabitBlockMenu(task: Task) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  if (!task.habit || task.completed_at) return { handlers: null, menu: null }
  const handlers = {
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); setAt({ x: e.clientX, y: e.clientY }) },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (!((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu')) return
      e.preventDefault()
      e.stopPropagation()
      const r = e.currentTarget.getBoundingClientRect()
      setAt({ x: r.left, y: r.bottom })
    },
    /** A finger's press: the long press opens the menu (no touch drag). Returns whether it took the press. */
    touch: (e: React.PointerEvent) => {
      if (e.pointerType !== 'touch') return false
      startHold(e, (x, y) => {
        // The release that follows is not a tap.
        window.addEventListener('pointerup', () => swallowNextClick(), { capture: true, once: true })
        setAt({ x, y })
      })
      return true
    },
  }
  const menu = at ? <Suspense fallback={null}><HabitBlockMenu task={task} x={at.x} y={at.y} onClose={() => setAt(null)} /></Suspense> : null
  return { handlers, menu }
}
