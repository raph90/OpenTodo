// A habit's own block on the calendar (fork: habit-calendar-menu): its menu at a
// right-click, Shift+F10, the menu key or a finger's double tap (where a task's double
// tap opens it; Open is in the menu). A long press still lifts the block to drag.
import { Suspense, useState } from 'react'
import { lazy } from '../../lib/lazy'
import type { Task } from '../../lib/types'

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
    /** A finger's double tap (doubleTap.ts) opens the menu at the tap. */
    openAt: (x: number, y: number) => setAt({ x, y }),
  }
  const menu = at ? <Suspense fallback={null}><HabitBlockMenu task={task} x={at.x} y={at.y} onClose={() => setAt(null)} /></Suspense> : null
  return { handlers, menu }
}
