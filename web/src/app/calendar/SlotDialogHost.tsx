// One slot dialog for the whole calendar (fork: slot-dialog): it is hosted outside the grid and the
// phone agenda, so resizing between them keeps it and its unsaved note, and grid blocks and the
// overflow list under a `+N` marker open it the same way.
import { createContext, Suspense, useContext, useRef, useState, type ReactNode } from 'react'
import { lazy } from '../../lib/lazy'
import type { DayData, SlotHabit } from '../../lib/calendarDays'
import { useSlotViews } from '../../lib/slots'
import type { Task } from '../../lib/types'

const SlotDialog = lazy(() => import('./SlotDialog').then((m) => ({ default: m.SlotDialog })))
const NO_HABITS: readonly SlotHabit[] = []

const OpenSlotDialog = createContext<((key: string) => void) | null>(null)

/** Opens the calendar's slot dialog on a slot view's key; null outside a calendar that hosts one. */
export const useOpenSlotDialog = () => useContext(OpenSlotDialog)

export function SlotDialogHost({ days, taskMap, onOpenTask, children }: { days: readonly DayData[]; taskMap: ReadonlyMap<string, Task>; onOpenTask: (id: string) => void; children: ReactNode }) {
  const [key, setKey] = useState<string | null>(null)
  const day = key ? days.find((d) => d.slots.has(key)) : undefined
  const shown = key ? day?.slots.get(key) : undefined
  // The range moved past it (Week narrowed to three days on a phone): the dialog stays open, with its
  // unsaved note, on the slot as it stands now (read from the stored slots, not the grid); deleted, it closes.
  const last = useRef<{ id: string; date: string; habits: readonly SlotHabit[] } | null>(null)
  if (shown) last.current = { id: shown.slot.id, date: shown.slot.date ?? '', habits: day!.slotHabits.get(shown.key) ?? NO_HABITS }
  else if (!key) last.current = null
  const viewsOn = useSlotViews(taskMap)
  const live = !shown && last.current ? viewsOn?.(last.current.date).find((v) => v.slot.id === last.current!.id) : undefined
  const view = shown ?? live
  if (key && days.length > 0 && !view) setKey(null)
  const habits = shown ? day!.slotHabits.get(shown.key) ?? NO_HABITS : last.current?.habits ?? NO_HABITS
  return (
    <OpenSlotDialog value={setKey}>
      {children}
      {key && view && <Suspense fallback={null}><SlotDialog view={view} habits={habits} onClose={() => setKey(null)} onOpenTask={onOpenTask} /></Suspense>}
    </OpenSlotDialog>
  )
}
