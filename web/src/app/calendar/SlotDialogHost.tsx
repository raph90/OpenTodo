// One slot dialog for the whole calendar (fork: slot-dialog): it is hosted outside the grid and the
// phone agenda, so resizing between them keeps it and its unsaved note, and grid blocks and the
// overflow list under a `+N` marker open it the same way.
import { createContext, Suspense, useContext, useState, type ReactNode } from 'react'
import { lazy } from '../../lib/lazy'
import type { DayData, SlotHabit } from '../../lib/calendarDays'

const SlotDialog = lazy(() => import('./SlotDialog').then((m) => ({ default: m.SlotDialog })))
const NO_HABITS: readonly SlotHabit[] = []

const OpenSlotDialog = createContext<((key: string) => void) | null>(null)

/** Opens the calendar's slot dialog on a slot view's key; null outside a calendar that hosts one. */
export const useOpenSlotDialog = () => useContext(OpenSlotDialog)

export function SlotDialogHost({ days, onOpenTask, children }: { days: readonly DayData[]; onOpenTask: (id: string) => void; children: ReactNode }) {
  const [key, setKey] = useState<string | null>(null)
  const day = key ? days.find((d) => d.slots.has(key)) : undefined
  const view = key ? day?.slots.get(key) : undefined
  // The slot left the shown days (deleted, or the range moved): the dialog closes.
  if (key && days.length > 0 && !view) setKey(null)
  return (
    <OpenSlotDialog value={setKey}>
      {children}
      {view && <Suspense fallback={null}><SlotDialog view={view} habits={day!.slotHabits.get(view.key) ?? NO_HABITS} onClose={() => setKey(null)} onOpenTask={onOpenTask} /></Suspense>}
    </OpenSlotDialog>
  )
}
