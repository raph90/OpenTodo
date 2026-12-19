import type { MouseEvent } from 'react'
import { resettable } from '../../lib/moduleState'
import { rowClickMode } from '../../lib/rowClickPref'

// WebKit can report a finger's click as a mouse click or omit its pointer type.
let lastDown = ''
resettable('calendar-tap', () => { lastDown = '' })

/** Records a pointer down's type; installed once on the window, called directly by tests. */
export function notePointerDown(type: string): void {
  lastDown = type
}
if (typeof window !== 'undefined') window.addEventListener('pointerdown', (e) => notePointerDown(e.pointerType), { capture: true, passive: true })

/** Whether a click came from a finger (a PointerEvent click, a mouse event a touch fired, or a click after a touch's pointer down). */
export function byTouch(e: MouseEvent): boolean {
  const n = e.nativeEvent as PointerEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } }
  if (n.pointerType === 'touch' || n.sourceCapabilities?.firesTouchEvents) return true
  // Real mouse and pen presses replace lastDown. Keyboard clicks have no click count.
  return lastDown === 'touch' && e.detail !== 0
}

/** A finger opens on the first tap. A mouse or pen follows "Click a task to". */
export function clickOpens(e: MouseEvent, touch = byTouch(e)): boolean {
  return touch || (e.detail <= 1 && rowClickMode() === 'open')
}

export function tapTask(e: MouseEvent, id: string, onSelect: (id: string) => void, onOpen: (id: string) => void): void {
  const touch = byTouch(e)
  if (!touch) onSelect(id)
  if (clickOpens(e, touch)) onOpen(id)
}
