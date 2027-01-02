// Placing a habit from its card into today (OpenSpec change today-habit-deck D3, D5, D6): a card's
// press lifts it (a touch hold, a mouse drag); dropped on Today's list, a "When?" dialog asks the
// time, starting at the first hour of the part it fell on, and Done places today's next unplaced
// time there, for today only, with Undo and an offer to make it the habit's every-day time.
import { useState, type PointerEvent as ReactPointerEvent } from 'react'
import { beginDrag } from '../../lib/dnd'
import { everyDayAt } from '../../lib/habitActions'
import { placeHabit } from '../../lib/habitInstanceActions'
import type { HabitPlacement } from '../../lib/calendarDays'
import { getHabitInstance } from '../../lib/localData'
import { logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { createStore } from '../../lib/store'
import { Button, Dialog } from '../../ui'
import { act } from '../actionError'
import { ACTION_TOAST_MS, showBulkToast, showUndoToast } from '../bulk/toastStore'
import { TimeField } from '../datetime/TimeField'
import { useSoleHost } from './soleHost'

/** The first hour of a Today group, where "When?" starts (D5): Morning 09:00, Afternoon 13:00, This Evening 18:00, else 09:00. */
export function startOfGroup(key: string): string {
  return key === 'afternoon' ? '13:00' : key === 'evening' ? '18:00' : '09:00'
}

/** The Today group under a point, or null off Today's list (a card dropped back on the strip, the sidebar, a dialog). */
export function groupAt(x: number, y: number, doc: Document = document): string | null {
  const el = doc.elementFromPoint?.(x, y)
  if (!(el instanceof Element) || el.closest('[data-today-habits], [role="dialog"]')) return null
  const group = el.closest<HTMLElement>('[data-group]')?.dataset.group
  if (group) return group !== 'done' ? group : null
  // A Today with no groups yet (only untimed habits): its empty list takes the card, at 09:00.
  return !doc.querySelector('[data-group]') && el.closest('main') ? 'today' : null
}

interface WhenTarget { seriesId: string; title: string; at: string }
const when = createStore<WhenTarget | null>('habitPlaceWhen', null)

/** Lift a habit's card from its press (D5); a drop on Today's list asks "When?". */
export function liftCard(seriesId: string, title: string, e: ReactPointerEvent, onLift?: () => void): void {
  const settle = (x: number, y: number) => {
    const group = groupAt(x, y)
    if (group) when.set({ seriesId, title, at: startOfGroup(group) })
  }
  // Held and let go without moving, it asks "When?" in place: the drag's single-pointer alternative (accessibility-aa D3).
  beginDrag(e, { label: title, onStart: onLift, onDrop: (_key, x, y) => settle(x, y), onMiss: settle, onHoldRelease: () => askWhen(seriesId, title) })
}

/** Resolve the placement again: queued nudges must start at the last move, not the last render. */
export async function movePlacementWithUndo(placement: HabitPlacement, title: string, time: (current: string) => string): Promise<void> {
  const record = await getHabitInstance(placement.id)
  if (placement.date !== logicalToday() || !record?.moved_to || record.deleted_at || record.outcome !== 'open') return
  const to = time(record.moved_to)
  if (to !== record.moved_to) await placeWithUndo(placement.seriesId, title || t('Untitled'), to, placement.key)
}

/** "When?" for a card without dragging it: a right-click or a still hold (accessibility-aa D3). */
export function askWhen(seriesId: string, title: string): void {
  when.set({ seriesId, title, at: startOfGroup('today') })
}

/** Place today's next unplaced time at `to`, with Undo and Every day at… (D6); `key`, the placement a block moves (calendar-habit-placements D4). */
export async function placeWithUndo(seriesId: string, title: string, to: string, key?: string): Promise<void> {
  const r = await placeHabit(seriesId, to, key === undefined ? {} : { key })
  if (!r?.entry) return
  // A habit placed several times a day: its placements are today's only, so no Every day at… (calendar-habit-placements).
  if (r.many) { showUndoToast(t('{title} at {time} today', { title, time: to }), r.entry.id); return }
  const label = r.from ? t('{title} {from} moved to {time}', { title, from: r.from, time: to }) : t('{title} at {time} today', { title, time: to })
  showBulkToast(label, r.entry.id, { ttl: ACTION_TOAST_MS, action: { label: t('Every day at {time}', { time: to }), run: () => act(everyDayAt(seriesId, r.from, to).then((e) => { if (e?.entry) showUndoToast(e.label, e.entry.id) })) } })
}

/** The "When?" dialog of a dropped card; Today's strip renders it once. */
export function WhenHost() {
  const target = when.use()
  const mine = useSoleHost('HabitPlaceWhen')
  return target && mine ? <WhenDialog key={`${target.seriesId}:${target.at}`} target={target} onClose={() => when.set(null)} /> : null
}

function WhenDialog({ target, onClose }: { target: WhenTarget; onClose: () => void }) {
  const [at, setAt] = useState<string | null>(target.at)
  const done = () => {
    onClose()
    if (at) act(placeWithUndo(target.seriesId, target.title, at))
  }
  return (
    <Dialog title={t('When?')} onClose={onClose} size="sm" testId="habit-place-when">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); done() }}>
        <TimeField value={at} onChange={setAt} label={t('{title} today at', { title: target.title })} />
        <div className="flex justify-end gap-2">
          <Button type="submit" disabled={!at} data-place-done>{t('Add')}</Button>
        </div>
      </form>
    </Dialog>
  )
}

