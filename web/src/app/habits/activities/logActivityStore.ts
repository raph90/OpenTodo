// Whether "Log activity…" is open (OpenSpec change activities, D6). Tiny, on the
// first load; the dialog itself is lazy.
import { useSyncExternalStore } from 'react'
import { resettable } from '../../../lib/moduleState'

let open = false
const listeners = new Set<() => void>()
resettable('log activity', () => { open = false })

function set(next: boolean) {
  open = next
  for (const l of listeners) l()
}

export const openLogActivity = (): void => set(true)
export const closeLogActivity = (): void => set(false)

export function useLogActivityOpen(): boolean {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, () => open, () => false)
}
