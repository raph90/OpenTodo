// A slot opened whole (fork: slot-dialog): double-click a slot, or Open slot in its popover. Its
// note, every task in its order, and the task chosen beside them. Ticked tasks take the
// list's bulk menu; a row is dragged, moved from its handle, or moved with Alt+↑/↓.
import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { DAY_MINUTES } from '../../lib/calendar'
import { composing } from '../../lib/composeKey'
import { t } from '../../lib/i18n'
import { lazy } from '../../lib/lazy'
import { useMe } from '../../lib/sharing'
import { dropInSlot, MAX_SLOT_NOTE, saveSlotNote, slotCount, stepInSlot, slotHabitDone, slotName, type SlotView } from '../../lib/slots'
import type { SlotHabit } from '../../lib/calendarDays'
import type { Task } from '../../lib/types'
import { undoBatch } from '../../lib/undo'
import { Button, Dialog, ErrorText, Icon, MoveHandle, Textarea } from '../../ui'
import { act } from '../actionError'
import { BulkActionsMenu } from '../bulk/BulkActions'
import { bulkToast, showUndoToast, updateBulkToast, useBulkToast } from '../bulk/toastStore'
import { stepMessage } from '../bulk/UndoToast'
import { useTaskDetailData } from '../PanelHost'
import { formatTime } from './grid'
import { openProjection } from './projections'
import { runSlot } from './slotActions'
import { SlotHabitMenu } from './SlotHabitMenu'
import { DetailScope } from '../task-detail/detailScope'
import { setLeaveGuard } from '../router'
import { setRefOpener } from '../RefChip'
import { useRefocusMoved } from './slotDialogFocus'
import { dispatchFor } from '../shortcuts/dispatch'

const TaskDetail = lazy(() => import('../task-detail/TaskDetail').then((m) => ({ default: m.TaskDetail })))

/** The slot's tasks this viewer sees, in the slot's own order (open and done together). */
function inSlotOrder(view: SlotView): Task[] {
  const byId = new Map([...view.open, ...view.done].map((x) => [x.id, x]))
  return (view.slot.task_ids ?? []).flatMap((id) => byId.get(id) ?? [])
}

export function SlotDialog({ view, habits = [], onClose, onOpenTask }: { view: SlotView; habits?: readonly SlotHabit[]; onClose: () => void; onOpenTask: (id: string) => void }) {
  const name = slotName(view.slot)
  const rows = useMemo(() => inSlotOrder(view), [view])
  const ids = rows.map((x) => x.id)
  // The live note until the person edits it: a sync while the dialog is open is never written back.
  // A saved draft shows until the live note has it, so the field never flashes the old text.
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const live = view.slot.note ?? ''
  // The latest submission shows until every write is in and the live note has it, so an earlier
  // write landing first never shows the older text.
  const [inFlight, setInFlight] = useState(0)
  // The clock the last save stored: a live note at that clock or a newer one (a synced edit) replaces the copy shown.
  const [savedClock, setSavedClock] = useState<number | null>(null)
  const liveClock = view.slot._clock?.note?.ts ?? 0
  if (saving !== null && inFlight === 0 && (saving.trim() === live || (savedClock !== null && liveClock >= savedClock))) { setSaving(null); setSavedClock(null) }
  const [shown, setShown] = useState<string | null>(rows[0]?.id ?? null)
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
  const [dragging, setDragging] = useState<string | null>(null)
  const [dropAt, setDropAt] = useState<{ id: string; after: boolean } | null>(null)
  // Undo inside the dialog: the page's toast sits under its modal. Every offer raised while it is
  // open (a reorder, the note, a bulk action) is kept here until the next one or its Undo.
  const [handled, setHandled] = useState(() => bulkToast()?.key ?? 0)
  const toast = useBulkToast()
  // A message without Undo (an error, a result) shows here too, without the button.
  const [undo, setUndo] = useState<{ label: string; id: string | null; key: number } | null>(null)
  useEffect(() => {
    if (!toast || toast.key <= handled) return
    setHandled(toast.key)
    setUndo({ label: toast.label, id: toast.undoId ?? null, key: toast.key })
  }, [toast, handled])
  // Undo here says what it did, as the page's toast does, and settles that toast if it is still this offer's.
  const undoHere = async (offer: { id: string; key: number }) => {
    const message = stepMessage(await undoBatch(offer.id), false)
    if (bulkToast()?.key === offer.key) updateBulkToast({ undoId: null, result: message })
    setUndo((u) => (u?.key === offer.key ? { label: message, id: null, key: offer.key } : u))
  }
  const me = useMe()
  const { projects, labelMap, readOnly } = useTaskDetailData()
  const shownTask = rows.find((x) => x.id === shown)
  // A viewer's task is shown but never ticked: the bulk menu only takes tasks this person may edit.
  const picked = rows.filter((x) => ticked.has(x.id) && !readOnly(x)).map((x) => x.id)
  const tick = (id: string, on: boolean) => setTicked((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n })
  // A failed save keeps the text in the field and says so here (the page's toast sits under the modal);
  // closing waits for the save and stays open if it failed, so the text can be retried or copied.
  const [noteError, setNoteError] = useState<string | null>(null)
  const pending = useRef<Promise<boolean> | null>(null)
  const latest = useRef(0)
  // The text whose save last failed: leaving the field (towards Discard changes) does not retry it until it is edited.
  const failed = useRef<string | null>(null)
  const saveNote = (): Promise<boolean> => {
    // Against the note last sent, not the live one: a clear typed before the live note caught up still saves.
    if (draft === null || draft.trim() === (saving ?? live).trim()) { setDraft(null); return pending.current ?? Promise.resolve(true) }
    const text = draft
    const seq = ++latest.current
    setDraft(null)
    setSaving(text)
    setNoteError(null)
    setInFlight((n) => n + 1)
    const p = saveSlotNote(view.slot.id, text).then((r) => {
      if (r.error) throw new Error(r.error)
      if (r.entry) showUndoToast(r.label, r.entry.id)
      if (seq === latest.current) setSavedClock(r.clock ?? null)
      return true
    }).catch((err: unknown) => {
      // Only the latest submission gives its text back and says why; newer typing stays.
      if (seq !== latest.current) return false
      setSaving(null)
      setDraft((d) => d ?? text)
      failed.current = text
      setNoteError(err instanceof Error && err.message ? err.message : t("Couldn't save the note."))
      return false
    }).finally(() => { setInFlight((n) => n - 1); if (pending.current === p) pending.current = null })
    pending.current = p
    return p
  }
  // Back (Android) has used up the dialog's history entry by the time a failed save keeps it open:
  // the dialog mounts again for a new one, so the next Back still closes it, not the calendar.
  const [backKey, setBackKey] = useState(0)
  const backMark = useRef(0)
  useEffect(() => { backMark.current = (history.state as { overlay?: number } | null)?.overlay ?? 0 }, [backKey])
  // While a close waits for its save the note takes no more typing: those keys would go with the dialog.
  const [closing, setClosing] = useState(false)
  // One close at a time: a second request (Start focus, then Expand) while the save is pending is dropped;
  // a failed save lets the next one through.
  const closingNow = useRef(false), guarded = useRef(false)
  const close = (then?: () => void) => {
    if (closingNow.current) return
    closingNow.current = true
    setClosing(true)
    void saveNote().then((ok) => {
      // Saved: the guard lets go before the step leaves, so the dialog's own navigation is not caught by it.
      if (ok) { if (guarded.current) { setLeaveGuard(null); guarded.current = false } onClose(); then?.(); return }
      closingNow.current = false
      setClosing(false)
      if (backMark.current > ((history.state as { overlay?: number } | null)?.overlay ?? 0)) setBackKey((k) => k + 1)
    })
  }
  // Leaving the page another way (desktop Back, a link) with an unsaved note saves it first; a failed
  // save keeps the dialog and the draft (the router's leave guard).
  const leaveVia = useRef<(go: () => void) => void>(() => {})
  leaveVia.current = (go) => close(go)
  // Callers that keep the step for later (Connections, the bulk menu) reach the latest render's close().
  const leaveLatest = useRef((go: () => void) => leaveVia.current(go)).current
  // Also while a write is in flight: leaving waits for its result, so a failure still has the dialog to restore into.
  const dirty = draft !== null || inFlight > 0
  useEffect(() => {
    if (!dirty) return
    setLeaveGuard((go) => { leaveVia.current(go); return true })
    guarded.current = true
    return () => { if (guarded.current) setLeaveGuard(null); guarded.current = false }
  }, [dirty])
  // The bulk menu's steps that leave the page (Start focus) go through close() too.
  const bulkScope = { name: 'slot' as const, leave: leaveLatest }
  // Keyboard moves queue as a task and a direction, each against the order the one before stored:
  // two quick Alt+Down presses move a task down two places.
  const steps = useRef<Promise<unknown>>(Promise.resolve())
  const moving = useRefocusMoved(ids, view.slot.id)
  const step = (id: string, delta: -1 | 1) => {
    const shown = [...ids]
    moving.current = id
    steps.current = steps.current.then(() => runSlot(stepInSlot(view.slot.id, id, delta, shown))).catch(() => undefined)
  }
  const rowKey = (e: KeyboardEvent, id: string) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    step(id, e.key === 'ArrowUp' ? -1 : 1)
  }
  // The upper half of a row drops before it, the lower half after it.
  const over = (e: DragEvent<HTMLElement>, id: string) => {
    e.preventDefault()
    const box = e.currentTarget.getBoundingClientRect()
    const after = e.clientY > box.top + box.height / 2
    if (dropAt?.id !== id || dropAt.after !== after) setDropAt({ id, after })
  }
  const drop = (e: DragEvent, id: string) => {
    e.preventDefault()
    const at = dropAt?.id === id ? dropAt : { id, after: false }
    // The move itself (row, target, side), applied to the order as stored when it is written.
    if (dragging && dragging !== id) void runSlot(dropInSlot(view.slot.id, dragging, at.id, at.after, [...ids]))
    setDragging(null)
    setDropAt(null)
  }
  // A related task outside the slot (a subtask, the parent) opens as the calendar opens tasks.
  const open = (id: string) => { if (ids.includes(id)) setShown(id); else close(() => onOpenTask(id)) }
  // Links in the task's notes and comments (and its note editor) open through the slot: a task of
  // its own is selected, anything else opens once the note is saved and the dialog closed.
  const openVia = useRef(open)
  openVia.current = open
  useEffect(() => setRefOpener((kind, id, go) => (kind === 'task' ? openVia.current(id) : leaveVia.current(go))), [])
  return (
    <Dialog key={backKey} title={name} onClose={() => close()} size="xl" data-slot-dialog={view.slot.id}>
      {/* The calendar's own pointer and double-click handlers stay outside (the dialog is a portal of the slot). */}
      <div className="grid gap-4 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        <div className="min-w-0 space-y-3">
          <p className="text-meta text-muted tabular-nums">
            {formatTime(view.start)}–{formatTime(view.end === DAY_MINUTES ? DAY_MINUTES - 1 : view.end)} · <span className={view.overfull ? 'text-warning' : ''}>{slotCount(view, habits)}</span>
          </p>
          <Textarea value={draft ?? saving ?? live} readOnly={closing} rows={3} maxLength={MAX_SLOT_NOTE} placeholder={t('Add a note…')} aria-label={t('Note')} data-slot-note
            onChange={(e) => { failed.current = null; setDraft(e.target.value) }} onBlur={(e) => {
              // Towards Discard changes, or the failed text unedited, is no reason to save.
              if (e.relatedTarget instanceof HTMLElement && e.relatedTarget.matches('[data-slot-note-discard]')) return
              if (draft === null || draft !== failed.current) void saveNote()
            }} onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void saveNote() } }} />
          {noteError && (
            <div className="flex items-start gap-2">
              <ErrorText data-slot-note-error className="min-w-0 flex-1">{noteError}</ErrorText>
              {/* A save that keeps failing: close without it, the stored note as it was. */}
              <Button variant="secondary" size="sm" data-slot-note-discard onMouseDown={(e) => e.preventDefault()} onClick={() => { setDraft(null); setNoteError(null); onClose() }}>{t('Discard changes')}</Button>
            </div>
          )}
          {undo && (
            <div className="flex items-center gap-2 text-meta" key={undo.key}>
              <span role="status" className="min-w-0 flex-1 truncate text-muted">{undo.label}</span>
              {undo.id && <Button size="sm" variant="secondary" data-slot-dialog-undo onClick={() => act(undoHere({ id: undo.id!, key: undo.key }))}>{t('Undo')}</Button>}
            </div>
          )}
          {picked.length > 0 && (
            <div className="flex items-center gap-2" data-slot-bulk>
              {/* Start focus leaves through close(): the note is saved first, and a failed save keeps the dialog. */}
              <DetailScope value={bulkScope}>
                <BulkActionsMenu ids={picked} namedByContent noSchedule triggerClassName="inline-flex min-h-8 items-center rounded-control border border-default px-2 text-meta text-default hover:bg-hover"
                  trigger={t('{n, plural, one {Edit # task} other {Edit # tasks}}', { n: picked.length })} />
              </DetailScope>
              <Button size="sm" variant="ghost" onClick={() => setTicked(new Set())}>{t('Clear')}</Button>
            </div>
          )}
          <ul className="space-y-0.5" aria-label={t('Tasks in {title}', { title: name })}>
            {rows.map((task, i) => {
              const title = task.title || t('Untitled')
              const viewer = readOnly(task)
              return (
                <li key={task.id} draggable data-drag-id="slot-dialog-task" data-slot-dialog-row={task.id} data-drop={dropAt?.id === task.id ? (dropAt.after ? 'after' : 'before') : undefined}
                  onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; setDragging(task.id) }} onDragEnd={() => { setDragging(null); setDropAt(null) }}
                  onDragOver={(e) => over(e, task.id)} onDrop={(e) => drop(e, task.id)}
                  className={`flex min-h-8 items-center gap-1.5 rounded-control px-1 ${shown === task.id ? 'bg-hover' : 'hover:bg-hover'} ${dragging === task.id ? 'opacity-40' : ''} data-[drop=before]:shadow-[inset_0_2px_0_var(--ot-accent)] data-[drop=after]:shadow-[inset_0_-2px_0_var(--ot-accent)]`}> {/* tone-lint-allow: the dragged row */}
                  <MoveHandle label={t('Move {name}', { name: title })} first={i === 0} last={i === rows.length - 1} onMove={(delta) => step(task.id, delta)} className="text-faint" />
                  {/* A 44 px target on touch around the small box (design-system: target size). */}
                  <label className="touch-target inline-flex shrink-0 items-center justify-center">
                    <input type="checkbox" checked={ticked.has(task.id) && !viewer} disabled={viewer} onChange={(e) => tick(task.id, e.target.checked)} aria-label={t('Select {title}', { title })}
                      className="h-4 w-4 shrink-0 rounded-chip border-input accent-(--ot-accent) disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus" data-slot-dialog-tick />
                  </label>
                  <button type="button" aria-current={shown === task.id || undefined} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" onClick={() => setShown(task.id)} onKeyDown={(e) => rowKey(e, task.id)}
                    className={`min-w-0 flex-1 truncate text-start text-body outline-none focus-visible:underline ${task.completed_at ? 'text-muted line-through' : 'text-default'}`} data-slot-dialog-open>
                    {title}
                  </button>
                </li>
              )
            })}
          </ul>
          {/* The habits the slot holds count in it: listed after its tasks, opened as the grid opens them, never ticked or reordered here. */}
          {habits.length > 0 && (
            <ul className="space-y-0.5" aria-label={t('Habits in {title}', { title: name })}>
              {habits.map((h) => {
                const p = h.kind === 'projection' ? h.projection : null
                const task = h.kind === 'task' ? h.task : null
                const done = slotHabitDone(h)
                const title = (p ? p.title : task?.title) || t('Untitled')
                // Opened through close(), so a note being saved is kept when the save fails (the title and the menu's Open).
                const openHabit = () => { if (p) openProjection(p); else if (task) onOpenTask(task.series_id ?? task.id) }
                return (
                  <SlotHabitMenu key={h.id} h={h} onOpen={() => close(openHabit)}>{(menu) => (
                  <li data-slot-dialog-habit={h.id} className="flex min-h-8 items-center gap-1.5 rounded-control px-1 hover:bg-hover" onContextMenu={menu.onContextMenu} onKeyDown={menu.onKeyDown}>
                    <Icon name={done ? 'check' : 'repeat'} size="sm" className="shrink-0 text-faint" />
                    <button type="button" className={`min-w-0 flex-1 truncate text-start text-body outline-none focus-visible:underline ${done ? 'text-muted line-through' : 'text-default'}`}
                      onClick={() => close(openHabit)}>{title}</button>
                    {menu.button}
                  </li>
                  )}</SlotHabitMenu>
                )
              })}
            </ul>
          )}
        </div>
        {/* The Dialog stops keys before the window's shortcut listener: the task's own (Shift+C), from it or a dialog of its own, are handed on here. */}
        <div className="min-h-64 min-w-0 overflow-hidden rounded-card border border-default" data-slot-dialog-task onKeyDownCapture={(e) => { if (dispatchFor(e.nativeEvent, 'slot-dialog')) e.stopPropagation() }}>
          {shownTask && (
            <TaskDetail key={shownTask.id} taskId={shownTask.id} initial={shownTask} userId={me ?? undefined} readOnly={readOnly(shownTask)}
              projects={projects} labelMap={labelMap} onClose={() => setShown(null)} onOpen={open} onLeave={leaveLatest} variant="dialog" embedded />
          )}
        </div>
      </div>
    </Dialog>
  )
}
