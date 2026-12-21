// A slot opened whole (fork: slot-dialog): double-click a slot, or Open slot in its popover. Its
// note, every task in its order, and the task chosen beside them. Ticked tasks take the
// list's bulk menu; a row is dragged, moved from its handle, or moved with Alt+↑/↓.
import { useMemo, useState, type DragEvent, type KeyboardEvent } from 'react'
import { DAY_MINUTES } from '../../lib/calendar'
import { composing } from '../../lib/composeKey'
import { t } from '../../lib/i18n'
import { lazy } from '../../lib/lazy'
import { useMe } from '../../lib/sharing'
import { editSlot, MAX_SLOT_NOTE, reorderSlot, slotCount, slotName, type SlotView } from '../../lib/slots'
import type { Task } from '../../lib/types'
import { undoBatch } from '../../lib/undo'
import { Button, Dialog, MoveHandle, Textarea } from '../../ui'
import { act } from '../actionError'
import { BulkActionsMenu } from '../bulk/BulkActions'
import { useTaskDetailData } from '../PanelHost'
import { formatTime } from './grid'
import { runSlot } from './slotActions'

const TaskDetail = lazy(() => import('../task-detail/TaskDetail').then((m) => ({ default: m.TaskDetail })))

/** `order` with `id` moved to just before `before` (null: the end). */
export function moveBefore(order: readonly string[], id: string, before: string | null): string[] {
  const rest = order.filter((x) => x !== id)
  const i = before ? rest.indexOf(before) : -1
  return i < 0 ? [...rest, id] : [...rest.slice(0, i), id, ...rest.slice(i)]
}

/** The slot's tasks this viewer sees, in the slot's own order (open and done together). */
function inSlotOrder(view: SlotView): Task[] {
  const byId = new Map([...view.open, ...view.done].map((x) => [x.id, x]))
  return (view.slot.task_ids ?? []).flatMap((id) => byId.get(id) ?? [])
}

export function SlotDialog({ view, onClose, onOpenTask }: { view: SlotView; onClose: () => void; onOpenTask: (id: string) => void }) {
  const name = slotName(view.slot)
  const rows = useMemo(() => inSlotOrder(view), [view])
  const ids = rows.map((x) => x.id)
  // The live note until the person edits it: a sync while the dialog is open is never written back.
  const [draft, setDraft] = useState<string | null>(null)
  const [shown, setShown] = useState<string | null>(rows[0]?.id ?? null)
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
  const [dragging, setDragging] = useState<string | null>(null)
  const [dropAt, setDropAt] = useState<{ id: string; after: boolean } | null>(null)
  // Undo inside the dialog: the page's toast sits under its modal.
  const [undo, setUndo] = useState<{ label: string; id: string } | null>(null)
  const me = useMe()
  const { projects, labelMap, readOnly } = useTaskDetailData()
  const shownTask = rows.find((x) => x.id === shown)
  // A viewer's task is shown but never ticked: the bulk menu only takes tasks this person may edit.
  const picked = rows.filter((x) => ticked.has(x.id) && !readOnly(x)).map((x) => x.id)
  const tick = (id: string, on: boolean) => setTicked((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n })
  const saveNote = () => {
    if (draft === null) return
    setDraft(null)
    if (draft.trim() !== (view.slot.note ?? '')) void runSlot(editSlot(view.slot, { note: draft }))
  }
  const close = () => { saveNote(); onClose() }
  const reorder = (order: string[]) => act(reorderSlot(view.slot.id, order).then((r) => { if (r.entry) setUndo({ label: r.label, id: r.entry.id }) }))
  const step = (id: string, delta: -1 | 1) => {
    const i = ids.indexOf(id), j = i + delta
    if (i < 0 || j < 0 || j >= ids.length) return
    reorder(moveBefore(ids, id, delta < 0 ? ids[j] : ids[j + 1] ?? null))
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
    if (dragging && dragging !== id) {
      const i = ids.indexOf(at.id)
      reorder(moveBefore(ids, dragging, at.after ? ids[i + 1] ?? null : at.id))
    }
    setDragging(null)
    setDropAt(null)
  }
  // A related task outside the slot (a subtask, the parent) opens as the calendar opens tasks.
  const open = (id: string) => { if (ids.includes(id)) setShown(id); else { close(); onOpenTask(id) } }
  return (
    <Dialog title={name} onClose={close} size="xl" data-slot-dialog={view.slot.id}>
      {/* The calendar's own pointer and double-click handlers stay outside (the dialog is a portal of the slot). */}
      <div className="grid gap-4 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        <div className="min-w-0 space-y-3">
          <p className="text-meta text-muted tabular-nums">
            {formatTime(view.start)}–{formatTime(view.end === DAY_MINUTES ? DAY_MINUTES - 1 : view.end)} · <span className={view.overfull ? 'text-warning' : ''}>{slotCount(view)}</span>
          </p>
          <Textarea value={draft ?? view.slot.note ?? ''} rows={3} maxLength={MAX_SLOT_NOTE} placeholder={t('Add a note…')} aria-label={t('Note')} data-slot-note
            onChange={(e) => setDraft(e.target.value)} onBlur={saveNote} onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveNote() } }} />
          {undo && (
            <div className="flex items-center gap-2 text-meta" key={undo.id}>
              <span role="status" className="min-w-0 flex-1 truncate text-muted">{undo.label}</span>
              <Button size="sm" variant="secondary" data-slot-dialog-undo onClick={() => act(undoBatch(undo.id).then(() => setUndo(null)))}>{t('Undo')}</Button>
            </div>
          )}
          {picked.length > 0 && (
            <div className="flex items-center gap-2" data-slot-bulk>
              <BulkActionsMenu ids={picked} triggerClassName="inline-flex min-h-8 items-center rounded-control border border-default px-2 text-meta text-default hover:bg-hover"
                trigger={t('{n, plural, one {Edit # task} other {Edit # tasks}}', { n: picked.length })} />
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
                  <input type="checkbox" checked={ticked.has(task.id) && !viewer} disabled={viewer} onChange={(e) => tick(task.id, e.target.checked)} aria-label={t('Select {title}', { title })}
                    className="h-4 w-4 shrink-0 rounded-chip border-input accent-(--ot-accent) disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus" data-slot-dialog-tick />
                  <button type="button" aria-current={shown === task.id || undefined} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" onClick={() => setShown(task.id)} onKeyDown={(e) => rowKey(e, task.id)}
                    className={`min-w-0 flex-1 truncate text-start text-body outline-none focus-visible:underline ${task.completed_at ? 'text-muted line-through' : 'text-default'}`} data-slot-dialog-open>
                    {title}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="min-h-64 min-w-0 overflow-hidden rounded-card border border-default" data-slot-dialog-task>
          {shownTask && (
            <TaskDetail key={shownTask.id} taskId={shownTask.id} initial={shownTask} userId={me ?? undefined} readOnly={readOnly(shownTask)}
              projects={projects} labelMap={labelMap} onClose={() => setShown(null)} onOpen={open} variant="dialog" />
          )}
        </div>
      </div>
    </Dialog>
  )
}
