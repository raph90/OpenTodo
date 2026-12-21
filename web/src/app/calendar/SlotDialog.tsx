// A slot opened whole (fork: slot-dialog): double-click a slot, or Open in its popover. Its
// note, every task in its order, and the task chosen beside them. Ticked tasks take the
// list's bulk menu; a row is dragged, or moved with Alt+↑/↓, to reorder the slot.
import { useState, type DragEvent, type KeyboardEvent } from 'react'
import { DAY_MINUTES } from '../../lib/calendar'
import { composing } from '../../lib/composeKey'
import { t } from '../../lib/i18n'
import { lazy } from '../../lib/lazy'
import { useMe } from '../../lib/sharing'
import { editSlot, MAX_SLOT_NOTE, reorderSlot, slotCount, slotName, type SlotView } from '../../lib/slots'
import { Button, Dialog, Textarea } from '../../ui'
import { BulkActionsMenu } from '../bulk/BulkActions'
import { useTaskDetailData } from '../PanelHost'
import { formatTime } from './grid'
import { runSlot } from './slotActions'

const TaskDetail = lazy(() => import('../task-detail/TaskDetail').then((m) => ({ default: m.TaskDetail })))

export function SlotDialog({ view, onClose }: { view: SlotView; onClose: () => void }) {
  const name = slotName(view.slot)
  const rows = [...view.open, ...view.done]
  const [note, setNote] = useState(view.slot.note ?? '')
  const [shown, setShown] = useState<string | null>(rows[0]?.id ?? null)
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
  const [dragging, setDragging] = useState<string | null>(null)
  const me = useMe()
  const { projects, labelMap, readOnly } = useTaskDetailData()
  const shownTask = rows.find((x) => x.id === shown)
  const picked = rows.filter((x) => ticked.has(x.id)).map((x) => x.id)
  const tick = (id: string, on: boolean) => setTicked((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n })
  const saveNote = () => { if (note.trim() !== (view.slot.note ?? '')) void runSlot(editSlot(view.slot, { note })) }
  // Before the row it lands on, or at the end below the last.
  const move = (id: string, before: string | null) => void runSlot(reorderSlot(view.slot, id, before))
  const rowKey = (e: KeyboardEvent, i: number) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    const id = rows[i].id
    if (e.key === 'ArrowUp' && i > 0) move(id, rows[i - 1].id)
    if (e.key === 'ArrowDown' && i < rows.length - 1) move(id, rows[i + 2]?.id ?? null)
  }
  const drop = (e: DragEvent, before: string | null) => {
    e.preventDefault()
    if (dragging && dragging !== before) move(dragging, before)
    setDragging(null)
  }
  return (
    <Dialog title={name} onClose={onClose} size="xl" data-slot-dialog={view.slot.id}>
      {/* The calendar's own pointer and double-click handlers stay outside (the dialog is a portal of the slot). */}
      <div className="grid gap-4 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        <div className="min-w-0 space-y-3">
          <p className="text-meta text-muted tabular-nums">
            {formatTime(view.start)}–{formatTime(view.end === DAY_MINUTES ? DAY_MINUTES - 1 : view.end)} · <span className={view.overfull ? 'text-warning' : ''}>{slotCount(view)}</span>
          </p>
          <Textarea value={note} rows={3} maxLength={MAX_SLOT_NOTE} placeholder={t('Add a note…')} aria-label={t('Note')} data-slot-note
            onChange={(e) => setNote(e.target.value)} onBlur={saveNote} onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveNote() } }} />
          {picked.length > 0 && (
            <div className="flex items-center gap-2" data-slot-bulk>
              <BulkActionsMenu ids={picked} triggerClassName="inline-flex min-h-8 items-center rounded-control border border-default px-2 text-meta text-default hover:bg-hover"
                trigger={t('{n, plural, one {Edit # task} other {Edit # tasks}}', { n: picked.length })} />
              <Button size="sm" variant="ghost" onClick={() => setTicked(new Set())}>{t('Clear')}</Button>
            </div>
          )}
          <ul className="space-y-0.5" aria-label={t('Tasks in {title}', { title: name })} onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, null)}>
            {rows.map((task, i) => (
              <li key={task.id} draggable data-slot-dialog-row={task.id} data-dragging={dragging === task.id || undefined}
                onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; setDragging(task.id) }} onDragEnd={() => setDragging(null)}
                onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.stopPropagation(); drop(e, task.id) }}
                className={`flex min-h-8 items-center gap-2 rounded-control px-1.5 ${shown === task.id ? 'bg-hover' : 'hover:bg-hover'} ${dragging === task.id ? 'opacity-40' : ''}`}>
                <input type="checkbox" checked={ticked.has(task.id)} onChange={(e) => tick(task.id, e.target.checked)} aria-label={t('Select {title}', { title: task.title || t('Untitled') })}
                  className="h-4 w-4 shrink-0 rounded-chip border-input accent-(--ot-accent) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus" data-slot-dialog-tick />
                <button type="button" aria-current={shown === task.id || undefined} onClick={() => setShown(task.id)} onKeyDown={(e) => rowKey(e, i)}
                  className={`min-w-0 flex-1 truncate text-start text-body outline-none focus-visible:underline ${task.completed_at ? 'text-muted line-through' : 'text-default'}`} data-slot-dialog-open>
                  {task.title || t('Untitled')}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="min-h-64 min-w-0 overflow-hidden rounded-card border border-default" data-slot-dialog-task>
          {shownTask && (
            <TaskDetail key={shownTask.id} taskId={shownTask.id} initial={shownTask} userId={me ?? undefined} readOnly={readOnly(shownTask)}
              projects={projects} labelMap={labelMap} onClose={() => setShown(null)} onOpen={setShown} variant="dialog" />
          )}
        </div>
      </div>
    </Dialog>
  )
}
