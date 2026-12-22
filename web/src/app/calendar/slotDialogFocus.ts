// The slot dialog's moved row keeps focus (fork: slot-dialog): re-rendered in its new place it can lose
// it, and the next Alt+arrow would then have no row. Given back only if focus fell to the page.
import { useLayoutEffect, useRef, type MutableRefObject } from 'react'

/** Set `.current` to the id a keyboard move is about to move; its title is focused again after the reorder renders. */
export function useRefocusMoved(ids: readonly string[], slotId: string): MutableRefObject<string | null> {
  const moving = useRef<string | null>(null)
  const order = ids.join()
  useLayoutEffect(() => {
    const id = moving.current
    if (!id) return
    moving.current = null
    const a = document.activeElement
    if (a && a !== document.body) return
    document.querySelector<HTMLElement>(`[data-slot-dialog="${slotId}"] [data-slot-dialog-row="${id}"] [data-slot-dialog-open]`)?.focus()
  }, [order, slotId])
  return moving
}
