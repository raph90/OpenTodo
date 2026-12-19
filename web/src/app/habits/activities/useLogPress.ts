import { useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'

const HOLD_MS = 500

export function useLogPress(onTap: () => void, onAsk: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const held = useRef(false)
  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = undefined }
  return {
    onPointerDown: (e: PointerEvent) => {
      held.current = false
      if (e.pointerType !== 'touch') return
      clear()
      timer.current = setTimeout(() => { held.current = true; onAsk() }, HOLD_MS)
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onPointerMove: (e: PointerEvent) => { if (e.pointerType === 'touch' && (Math.abs(e.movementX) > 4 || Math.abs(e.movementY) > 4)) clear() },
    onClick: () => { if (held.current) { held.current = false; return } onTap() },
    // A touch hold may also fire contextmenu: the hold has asked already.
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault()
      if (held.current) return
      // Some phones send contextmenu before the hold timer and a click on release.
      held.current = true
      clear()
      onAsk()
    },
    onKeyDown: (e: KeyboardEvent) => {
      held.current = false
      if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); onAsk() }
    },
  }
}
