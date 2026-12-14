// A second tap opens a calendar task on a touch screen (GitHub issue #2098): the
// calendar opens a task on a double-click, which a finger never sends. The first
// tap still selects; a second tap on the same task within DOUBLE_TAP_MS opens it,
// the touch twin of the double-click. Mouse and pen clicks are unchanged.
import type { MouseEvent } from 'react'
import { resettable } from '../../lib/moduleState'

/** How close two taps on one task must be to count as a double-tap. */
export const DOUBLE_TAP_MS = 350

let last: { id: string; at: number } | null = null
// The pointer type of the latest pointer down: Safari (and the iOS app's web view) fires a
// tap's click as a plain mouse event with no pointer type, so the down says what it was
// (calendar-open-fixes).
let lastDown = ''
resettable('calendar-double-tap', () => { last = null; lastDown = '' })

/** Records a pointer down's type; installed once on the window, called directly by tests. */
export function notePointerDown(type: string): void {
  lastDown = type
}
if (typeof window !== 'undefined') window.addEventListener('pointerdown', (e) => notePointerDown(e.pointerType), { capture: true, passive: true })

/** Whether a click came from a finger (a PointerEvent click, a mouse event a touch fired, or a click after a touch's pointer down). */
export function byTouch(e: MouseEvent): boolean {
  const n = e.nativeEvent as PointerEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } }
  if (n.pointerType === 'touch' || n.sourceCapabilities?.firesTouchEvents) return true
  // A click that names a mouse or a pen is one; one that names nothing follows its down, unless
  // the keyboard made it (no click count), which opens as before.
  return !n.pointerType && lastDown === 'touch' && e.detail !== 0
}

/**
 * The click of a calendar task: selects it, and on a touch screen opens it when it is
 * the second tap on the same task in a row. `now` is for tests.
 */
export function tapTask(e: MouseEvent, id: string, onSelect: (id: string) => void, onOpen: (id: string) => void, now = performance.now()): void {
  if (!byTouch(e)) { onSelect(id); return }
  if (last && last.id === id && now - last.at <= DOUBLE_TAP_MS) {
    last = null
    onOpen(id)
    return
  }
  last = { id, at: now }
  onSelect(id)
}
