// One slot dialog for the whole calendar (fork: slot-dialog): it is hosted outside the grid and the
// phone agenda, so resizing between them keeps it and its unsaved note, and grid blocks and the
// overflow list under a `+N` marker open it the same way.
import { createContext, Suspense, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { lazy } from '../../lib/lazy'
import type { DayData, SlotHabit } from '../../lib/calendarDays'
import { SLOT_KEY, useSlots, type SlotView } from '../../lib/slots'

const SlotDialog = lazy(() => import('./SlotDialog').then((m) => ({ default: m.SlotDialog })))
const NO_HABITS: readonly SlotHabit[] = []

const OpenSlotDialog = createContext<((key: string) => void) | null>(null)

/** Opens the calendar's slot dialog on a slot view's key; null outside a calendar that hosts one. */
export const useOpenSlotDialog = () => useContext(OpenSlotDialog)

export function SlotDialogHost({ days, kept, onKeep, onOpenTask, children }: { days: readonly DayData[]; kept?: DayData; onKeep: (date: string | null) => void; onOpenTask: (id: string) => void; children: ReactNode }) {
  const [key, setKey] = useState<string | null>(null)
  // The slot by its id, wherever it is now: a slot the grid no longer shows (a resize, a synced move)
  // keeps the dialog, and the calendar builds its current day with the grid's data and filters (`kept`).
  const slots = useSlots()
  const stored = key?.startsWith(SLOT_KEY) ? slots.find((s) => SLOT_KEY + s.id === key) : undefined
  const onGrid = !!key && days.some((d) => d.slots.has(key))
  const keep = key && !onGrid && stored && !stored.deleted_at ? stored.date ?? null : null
  useEffect(() => { onKeep(keep) }, [keep, onKeep])
  const day = key ? days.find((d) => d.slots.has(key)) ?? (kept?.slots.has(key) ? kept : undefined) : undefined
  const shown = key ? day?.slots.get(key) : undefined
  // Only between a move and the kept day's first build does the dialog show the slot as last drawn.
  const last = useRef<{ view: SlotView; habits: readonly SlotHabit[] } | null>(null)
  if (shown) last.current = { view: shown, habits: day!.slotHabits.get(shown.key) ?? NO_HABITS }
  else if (!key) last.current = null
  // Deleted (a tombstone, or gone from the stored slots): it closes.
  const gone = !!key && days.length > 0 && (stored ? !!stored.deleted_at : !shown)
  if (gone) setKey(null)
  const view = gone ? undefined : shown ?? last.current?.view
  const habits = shown ? day!.slotHabits.get(shown.key) ?? NO_HABITS : last.current?.habits ?? NO_HABITS
  return (
    <OpenSlotDialog value={setKey}>
      {children}
      {key && view && <Suspense fallback={null}><SlotDialog view={view} habits={habits} onClose={() => setKey(null)} onOpenTask={onOpenTask} /></Suspense>}
    </OpenSlotDialog>
  )
}
