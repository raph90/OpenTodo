// Plan from a list on Today (fork: today-plan-list): while Today is shown, the planning list's
// tasks drag onto Today (or a part of the day's heading) to plan them for today, or are planned
// with s or Enter; the list opens again when it was left open. Loaded lazily by Today.
import { useRef } from 'react'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { openTaskPanel } from '../panel'
import { usePlanActions, usePlanPanel, type PlanActions } from '../calendar/PlanPanel'
import { beginDrag } from '../../lib/dnd'
import type { DayPart } from '../../lib/dayParts'

const PARTS = new Set(['morning', 'afternoon', 'evening', 'none'])

/** Plans `id` for today, in `part` when given (null: Any time), with Undo. */
export async function planToday(id: string, part?: DayPart | null): Promise<void> {
  const { todayPlanUndoable } = await import('../../lib/undoActions')
  const r = await todayPlanUndoable([id], part)
  if (r.entry || r.label) showUndoToast(r.label, r.entry?.id ?? null)
}

/** Where a drag from the list landed: a part heading, another target of the page or sidebar, or Today itself. */
export async function dropOnToday(id: string, key: string): Promise<void> {
  if (key.startsWith('drop:part:')) {
    const part = key.slice('drop:part:'.length)
    if (PARTS.has(part)) return planToday(id, part === 'none' ? null : part as DayPart)
  }
  if (key.startsWith('drop:') && key !== 'drop:today') {
    const { dropUndoable } = await import('../../lib/undoActions')
    const r = await dropUndoable(key.slice('drop:'.length), [id])
    if (r?.entry) showUndoToast(r.label, r.entry.id)
    return
  }
  return planToday(id)
}

export default function TodayPlanHost() {
  usePlanPanel()
  const actions = useRef<PlanActions>({
    onPointerDown: (e, id) => {
      beginDrag(e, {
        label: (e.currentTarget as HTMLElement | null)?.textContent ?? '',
        taskDrops: true,
        onDrop: (key) => act(dropOnToday(id, key)),
        // A release over Today's list, with no heading or group under it, plans for today.
        onMiss: (x, y) => { if (document.elementFromPoint?.(x, y)?.closest('[data-main-scroller]')) act(planToday(id)) },
      })
    },
    onPlace: (id) => act(planToday(id)),
    onOpen: (id) => openTaskPanel(id),
  })
  usePlanActions(actions)
  return null
}
