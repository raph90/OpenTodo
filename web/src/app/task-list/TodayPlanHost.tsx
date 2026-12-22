// Plan from a list on Today (fork: today-plan-list): while Today is shown, the planning list's
// tasks drag onto Today (or a part of the day's heading) to plan them for today, or are planned
// with s or Enter (with a tap where the list covers Today); the list opens again when it was left open. Only
// tasks the person may edit move. Loaded lazily by Today.
import { useMemo, useRef } from 'react'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { openTaskPanel, SPLIT_QUERY } from '../panel'
import { usePlanActions, usePlanPanel, type PlanActions } from '../calendar/PlanPanel'
import { beginDrag } from '../../lib/dnd'
import { useTasksOfEveryWorkspace } from '../../lib/liveTasks'
import { getTask, useMembershipMap } from '../../lib/localData'
import type { Task } from '../../lib/types'
import { canEditTasks, roleOf } from '../../lib/sharing'
import { useMediaQuery } from '../../ui'
import type { DayPart } from '../../lib/dayParts'

const PARTS = new Set(['morning', 'afternoon', 'evening', 'none'])

/** Plans `id` for today, in `part` when given (null: Any time), with Undo. */
export async function planToday(id: string, part?: DayPart | null): Promise<void> {
  const { todayPlanUndoable } = await import('../../lib/undoActions')
  const r = await todayPlanUndoable([id], part)
  if (r.entry || r.label) showUndoToast(r.label, r.entry?.id ?? null)
}

/**
 * Where a drag from the list landed: a part heading, a group of Today, one of its slots, or another task target
 * (the sidebar's projects, labels and Inbox, whose rows offer one only to those who may add).
 * Any other target is not Today: nothing happens.
 */
export async function dropOnToday(id: string, key: string, inToday = false): Promise<void> {
  if (key.startsWith('drop:part:')) {
    const part = key.slice('drop:part:'.length)
    if (PARTS.has(part)) return planToday(id, part === 'none' ? null : part as DayPart)
  }
  // A row of Today's list (`task:<id>`) is Today too, while the release is inside its list.
  if (key === 'drop:today' || key.startsWith('today-group:') || (inToday && key.startsWith('task:'))) return planToday(id)
  // One of Today's slots: the task joins it, on the slot's day (one batch with Undo).
  if (inToday && key.startsWith('slot:')) {
    const { applySlotDrop } = await import('./slotDrop')
    await applySlotDrop(id, { slot: key.slice('slot:'.length), before: null })
    return
  }
  if (key.startsWith('drop:')) {
    const { dropUndoable } = await import('../../lib/undoActions')
    const r = await dropUndoable(key.slice('drop:'.length), [id])
    // A drop that writes nothing still says why (as taskDrop.ts does).
    if (r?.label) showUndoToast(r.label, r.entry?.id ?? null)
  }
}

const inToday = (x: number, y: number) => !!document.elementFromPoint?.(x, y)?.closest('[data-main-scroller]')

/** After a task left the list, focus the one beside it (or the list's first), so s plans the next. */
function focusAfter(id: string): () => void {
  const list = () => document.querySelector('[data-panel-frame="calendar-plan"]')
  const row = list()?.querySelector(`[data-tray-task="${id}"]`)?.closest('li')
  const next = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector<HTMLElement>('[data-tray-task]')?.dataset.trayTask ?? null
  return () => requestAnimationFrame(() => {
    const at = (key: string | null) => (key ? list()?.querySelector<HTMLElement>(`[data-tray-task="${key}"]`) : null)
    ;(at(next) ?? at(id) ?? list()?.querySelector<HTMLElement>('[data-tray-task]'))?.focus({ preventScroll: true })
  })
}

export default function TodayPlanHost() {
  usePlanPanel()
  // A saved view as the source can list tasks of other workspaces (runView's scope).
  const tasks = useTasksOfEveryWorkspace()
  const memberMap = useMembershipMap()
  const byId = useMemo(() => new Map((tasks ?? []).map((task) => [task.id, task])), [tasks])
  // Where the list covers Today (below the split width, as tapPlace.tsx), a tap plans.
  const covered = !useMediaQuery(SPLIT_QUERY)
  const may = (task: Task | undefined) => !!task && !task.completed_at && canEditTasks(roleOf(task.project_id, memberMap))
  const editable = (id: string) => may(byId.get(id))
  const place = (id: string) => {
    const back = focusAfter(id)
    // Read the task when the live list has not caught up yet, so an early s still plans it.
    act((async () => { if (may(byId.get(id) ?? await getTask(id))) await planToday(id).then(back) })())
  }
  const actions = useRef<PlanActions>({ onPointerDown: () => {}, onPlace: () => {}, onOpen: () => {} })
  actions.current = {
    onPointerDown: (e, id) => {
      if (!editable(id)) return
      beginDrag(e, {
        label: (e.currentTarget as HTMLElement | null)?.textContent ?? '',
        taskDrops: true,
        onDrop: (key, x, y) => act(dropOnToday(id, key, inToday(x, y))),
        // A release over Today's list, with no heading or group under it, plans for today.
        onMiss: (x, y) => { if (inToday(x, y)) act(planToday(id)) },
      })
    },
    onPlace: place,
    onOpen: (id) => openTaskPanel(id),
    // Where the list covers Today: a tap plans the task for today.
    onTap: covered ? place : undefined,
  }
  usePlanActions(actions)
  return null
}
