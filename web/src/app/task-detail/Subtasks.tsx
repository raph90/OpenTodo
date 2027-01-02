// The task's subtasks as a quiet checklist under a heading that carries the weight
// (sidebar-brand-and-row-grid D7): "Subtasks", "2 of 5" and the progress bar, then
// borderless 32 px rows with a 16 px checkbox, and the add field as the last row. On the
// task page the list keeps its bordered block (task-full-page D1) with the same rows.
// On a phone the count alone says the progress: no bar or percentage (phone-ease D5).
// With two subtasks or more the head has "One at a time" (subtask-flow): the task's
// subtasks are then offered in list order, each after the one before. Where the list
// has its add line, each open subtask has a handle that moves it (subtask-panel-order).
// An open subtask shows its do date and its labels after its title, in the list row's
// words and tones (subtask-row-facts, GitHub issue #2791).
import { useSelection } from '../selection'
import { SelectionTick } from '../swipeSelection'
import { BulkActionsMenu, SelectionBar } from '../bulk/BulkActions'
import { RowScheduleSheet, useRowSwipe } from '../task-list/RowSwipe'
import { ScheduleSheetDrawContext } from '../task-list/rowDraw'
import { calendarPlanActions } from '../calendar/planActions'
import { type FormEvent, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createSubtask } from '../../lib/ops'
import { useLineTokens } from '../quickadd/lineTokens'
import type { Task } from '../../lib/types'
import { t } from '../../lib/i18n'
import { Icon, LabelChips, MoveHandle, ProgressRing, ReadAs, Switch, ToneText, useMediaQuery } from '../../ui'
import { describeDue, localDueOf, logicalToday } from '../../lib/dates'
import { useLabels } from '../../lib/localData'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { ladderTone } from '../rowTone'
import { progressMap, subtaskEstimate } from '../../lib/subtasks'
import { formatMinutes } from '../../lib/duration'
import { taskFlowOf } from '../../lib/flow'
import { useFlowView } from '../../lib/useFlow'
import { useLiveTasks } from '../../lib/liveTasks'
import { useToday } from '../useViews'
import { PRIORITY_RING } from '../../lib/priority'
import { flowUndoable } from '../../lib/undoActions'
import { showUndoToast } from '../bulk/toastStore'
import { addTasksUndoable, subtaskInputs } from '../../lib/pasteTasks'
import { showBulkToast } from '../bulk/toastStore'
import { usePasteOffer } from '../quickadd/PasteOffer'
import { LineField } from '../LineField'
import { useSubtaskOrder } from './subtaskOrder'
import { createStoredValue, jsonCodec } from '../../lib/deviceStorage'

/** Show completed in a task's Subtasks: a preference of this device, off by default (subtasks-completed). */
const showLaterSubtasks = createStoredValue('ot.subtasks-show-later', jsonCodec<boolean>(false, (v) => (typeof v === 'boolean' ? v : null)), { crossTab: true })
const showCompletedSubtasks = createStoredValue('ot.subtasks-show-completed', jsonCodec<boolean>(false, (v) => (typeof v === 'boolean' ? v : null)), { crossTab: true })

export interface SubtasksProps {
  task: Task
  items: Task[]
  progress: { done: number; total: number }
  readOnly: boolean
  /** The docked side panel beside the calendar: open subtasks drag onto it. Never in the modal task dialog, which makes the calendar inert. */
  calendarDrag?: boolean
  /** The page's bordered block (head, rows, add line) instead of the panel's bare list. */
  boxed?: boolean
  /** The add line under the list (off in an expanded row, row-expand D3). */
  add?: boolean
  onToggle: (task: Task) => void
  onOpen?: (id: string) => void
}


/**
 * A floating task panel's scrim covers the calendar (touch tablets): while a subtask is dragged out
 * of the panel, the scrim lets the drag find the grid below, until the press ends or is cancelled.
 */
function scrimThrough(): void {
  const scrims = [...document.querySelectorAll<HTMLElement>('[data-panel-scrim]')]
  if (!scrims.length) return
  for (const el of scrims) el.style.pointerEvents = 'none'
  const restore = () => {
    for (const el of scrims) el.style.pointerEvents = ''
    window.removeEventListener('pointerup', release, true)
    window.removeEventListener('pointercancel', restore, true)
  }
  // On release, after the drop's own pointerup handlers: Month and Plan hit-test the release point
  // through the scrim. A cancel restores at once.
  const release = () => { window.setTimeout(restore, 0) }
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', restore, true)
}
export function Subtasks({ task, items, progress, readOnly, boxed = false, add = true, calendarDrag = false, onToggle, onOpen }: SubtasksProps) {
  // 32 px rows (44 px on a coarse pointer), no border, no background of their own.
  const row = `group flex min-h-8 items-center gap-2 rounded-control pointer-coarse:min-h-11 hover:bg-sunken dark:hover:bg-raised ${boxed ? 'mx-1 px-2' : 'px-1'}`
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0
  const inOrder = taskFlowOf(task) === 'sequential'
  // Where subtasks are listed with their add line, in every mode: it is about what the page shows.
  const flow = add && items.length > 1 && (inOrder || !readOnly)
  // A subtask waiting in sequence (its parent's One at a time, or a parent or project step before it)
  // is dimmed and reads "After <step>", as in lists (project-flow).
  const all = useLiveTasks()
  const flowView = useFlowView(all, useToday())
  // A subtask with subtasks of its own shows their progress, as a row in a list does (#2940).
  const nested = useMemo(() => progressMap(all ?? []), [all])
  // What the subtasks at every depth are estimated at, and what is left (GitHub issue 3787).
  const estimate = useMemo(() => subtaskEstimate(task.id, all ?? []), [all, task.id])
  const labels = useLabels()
  const labelMap = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels])
  const dt = useDateTimeFormat()
  const today = logicalToday()
  // Two open subtasks or more can change places, where the task itself can still be worked on.
  // Open subtasks lead; completed ones fall to a Completed section, hidden until Show completed (subtasks-completed).
  const open = useMemo(() => items.filter((c) => !c.completed_at), [items])
  const done = useMemo(() => items.filter((c) => c.completed_at).sort((a, b) => (b.completed_at ?? 0) - (a.completed_at ?? 0)), [items])
  const showDone = showCompletedSubtasks.use()
  // One at a time: the steps after the current one wait under Show later (subtasks-completed).
  const showLater = showLaterSubtasks.use()
  const waiting = (c: Task) => inOrder && !c.completed_at && !!flowView.waitsFor(c.id)
  const order = useSubtaskOrder(task, open)
  // Ticking or reopening a subtask moves its row to the other list, which takes keyboard focus
  // with it: focus goes to the row now in its place, or to the list's toggle (PR 165 review).
  const section = useRef<HTMLElement>(null)
  // \`at\`: a loss of focus long after the step is not this step's doing and is left alone.
  const refocus = useRef<{ list: 'open' | 'done'; index: number; handle?: boolean; at: number } | null>(null)
  const toggle = (c: Task, button: HTMLButtonElement) => {
    const list = c.completed_at ? 'done' : 'open'
    const ul = button.closest('ul')
    if (document.activeElement === button && ul) refocus.current = { list, index: [...ul.querySelectorAll('[data-subtask-row]')].indexOf(button.closest('li')!), at: Date.now() }
    onToggle(c)
  }
  useEffect(() => {
    const want = refocus.current
    const root = section.current
    const active = document.activeElement
    // Still where it was (the row has not moved yet), or the person has moved on.
    if (!want || !root || (active && active !== document.body && active.isConnected)) return
    refocus.current = null
    if (Date.now() - want.at > 2000) return
    // A step moved with the keyboard into Show later: focus goes to the new current step's handle.
    const handle = want.handle ? root.querySelector<HTMLElement>('[data-subtasks-list="open"] [data-subtask-row] [data-move-handle]') : null
    if (handle) return handle.focus()
    const checks = [...root.querySelectorAll<HTMLButtonElement>(`[data-subtasks-list="${want.list}"] [data-subtask-row] > button[aria-pressed]`)]
    const target = checks[Math.min(want.index, checks.length - 1)]
      ?? root.querySelector<HTMLElement>(want.list === 'open' ? '[data-subtasks-completed-toggle]' : '[data-subtasks-later-toggle], [data-subtasks-completed-toggle]')
    target?.focus()
  })
  const onCalendar = calendarDrag && !readOnly && calendarPlanActions() !== null
  const coarse = useMediaQuery('(pointer: coarse)')
  const enabled = coarse && !readOnly && !onCalendar && !task.completed_at
  const ids = useMemo(() => enabled ? open.map(c => c.id) : [], [enabled, open])
  const selection = useSelection(ids, () => !enabled)
  const selected = [...selection.ticked]
  const [manual, setManual] = useState(false)
  const selecting = enabled && (selected.length > 0 || manual)
  const clear = () => { setManual(false); setMenu(false); selection.clear() }
  const [menu, setMenu] = useState(false)
  const [schedule, setSchedule] = useState<Task | null>(null)
  const draw = useContext(ScheduleSheetDrawContext)
  const close = () => setSchedule(null)
  const movable = !selecting && add && !readOnly && !task.completed_at && items.filter((c) => !c.completed_at).length > 1
  const setInOrder = async (on: boolean) => {
    const r = await flowUndoable('task', task.id, on ? 'sequential' : '', on ? t('Subtasks one at a time') : t('Subtasks in any order'))
    if (r.entry) showUndoToast(r.label, r.entry.id)
  }
  const subtaskRow = (c: Task, ref?: (el: HTMLLIElement | null) => void) => {
          const picking = selecting && !c.completed_at
          const ticked = selection.ticked.has(c.id)
          const pick = () => selection.toggle(c.id)
          const after = c.completed_at ? null : flowView.waitsFor(c.id)
          const own = nested.get(c.id)
          const due = c.completed_at ? null : describeDue(c.due, today, undefined, dt.resolved)
          const chips = c.completed_at ? [] : (c.labels ?? []).flatMap((id) => labelMap.get(id) ?? [])
          return (
          <SubtaskRow key={c.id} rowRef={ref} task={c} enabled={enabled && !selecting && !c.completed_at}
            onComplete={() => onToggle(c)} onSelect={pick} onSchedule={() => setSchedule(c)}
            ticked={ticked} className={`${row}${order.dragging === c.id ? ' bg-sunken dark:bg-raised' : ''}`}>
            {picking ? <button type="button" className="touch-target inline-flex size-5 shrink-0 items-center justify-center"
              aria-label={c.title} aria-pressed={ticked} onClick={pick}><SelectionTick ticked={ticked} /></button> : <button
              type="button"
              aria-label={c.completed_at ? t('Reopen {title}', { title: c.title }) : t('Complete {title}', { title: c.title })}
              aria-pressed={!!c.completed_at}
              onClick={(e) => toggle(c, e.currentTarget)}
              disabled={readOnly}
              className="touch-target inline-flex size-5 shrink-0 items-center justify-center rounded-full"
            >
              {/* The circle is a span: on a touch screen the button grows to 44 px, the circle stays 16 px. */}
              <span data-check-mark className={`flex h-4 w-4 items-center justify-center rounded-full border-2 ${c.completed_at ? 'border-accent bg-accent text-on-accent' : `${PRIORITY_RING[c.priority]} hover:bg-success-soft`}`}>
                {c.completed_at && <Icon name="check" size={10} />}
              </span>
            </button>}
            {/* Beside a calendar, an open subtask drags onto a time as the planning list's tasks do. */}
            {onCalendar && !c.completed_at ? (
              <span data-drag-id="subtask-to-calendar" className="flex min-w-0 flex-1 cursor-grab select-none" onPointerDown={(e) => { scrimThrough(); calendarPlanActions()?.onPointerDown(e, c.id, 'panel') }}>
                <button type="button" className={`min-w-0 flex-1 truncate cursor-grab text-start text-body ${c.completed_at ? 'text-faint line-through' : after ? 'text-muted' : 'text-default'}`} onClick={() => picking ? pick() : onOpen?.(c.id)} aria-pressed={picking ? ticked : undefined} data-waiting={after ? '' : undefined}>
              {c.title || <span className="italic text-faint">{t('Untitled')}</span>}
            </button>
              </span>
            ) : (
              <button type="button" className={`min-w-0 flex-1 truncate text-start text-body ${c.completed_at ? 'text-faint line-through' : after ? 'text-muted' : 'text-default'}`} onClick={() => picking ? pick() : onOpen?.(c.id)} aria-pressed={picking ? ticked : undefined} data-waiting={after ? '' : undefined}>
              {c.title || <span className="italic text-faint">{t('Untitled')}</span>}
            </button>
            )}
            {chips.length > 0 && <span className="flex min-w-0 shrink items-center max-md:hidden" data-subtask-labels><LabelChips labels={chips} max={1} /></span>}
            {due && c.due && <ToneText tone={ladderTone(localDueOf(c.due).date, today)} icon="calendar-days" className="shrink-0" data-subtask-due="">{due.label}</ToneText>}
            {own && own.total > 0 && (
              <ToneText leading={<ProgressRing value={own.done / own.total} size={12} className="" />} className="shrink-0" data-subtask-children=""
                label={t('{done} of {total} subtasks completed', { done: own.done, total: own.total })}>
                {`${own.done}/${own.total}`}
              </ToneText>
            )}
            {after && (
              <ToneText icon="list-ordered" data-waits="" className="max-w-[45%] shrink" label={t('Waits for the previous step: {title}', { title: after })}>
                {t('After {title}', { title: after })}
              </ToneText>
            )}
            {/* Shown with the row under a mouse, always on a touch screen (hover-reveal). */}
            {movable && !c.completed_at && <MoveHandle className="hover-reveal" data-drag-id="subtask" {...order.handle(c)} />}
          </SubtaskRow>
          )
  }
  return (
    <section ref={section} aria-label={t('Subtasks')} data-subtasks className={boxed ? 'overflow-hidden rounded-card border border-default' : undefined}>
      {selecting && <SelectionBar ids={selected} onClear={clear} onDone={manual ? clear : undefined} menuOpen={menu} onMenuOpenChange={setMenu} menu={(trigger, triggerClassName) =>
        <BulkActionsMenu ids={selected} open={menu} onOpenChange={setMenu} trigger={trigger} triggerClassName={triggerClassName} noSchedule />} />}
      {schedule && (draw ? draw(schedule, close) : <RowScheduleSheet task={schedule} onClose={close} />)}
      {(items.length > 0 || boxed) && (
        // The switch sits beside the heading, never inside it, so the heading reads as its name and count.
        <div className={`flex min-h-8 items-center gap-2 text-meta ${boxed ? 'px-3' : 'px-1'}`} data-subtasks-head>
          <h3 className="flex items-baseline gap-2 whitespace-nowrap font-medium text-default">
            {t('Subtasks')}
            {items.length > 0 && <span className="font-normal tabular-nums text-faint" data-subtask-count>{t('{done} of {total}', progress)}</span>}
          </h3>
          {items.length > 0 && estimate && (
            <span className="min-w-0 truncate tabular-nums text-faint" data-subtask-estimate>
              {estimate.left > 0 && estimate.left < estimate.total
                ? t('{left} left of {total}', { left: formatMinutes(estimate.left), total: formatMinutes(estimate.total) })
                : t('{total} estimated', { total: formatMinutes(estimate.total) })}
            </span>
          )}
          {enabled && open.length > 0 && !selecting && <button type="button" className="touch-target text-accent" onClick={() => setManual(true)}>{t('Select')}</button>}
          {flow && (
            <span className="ms-auto" data-subtask-flow>
              <Switch checked={inOrder} onChange={(on) => { void setInOrder(on) }} label={t('One at a time')} disabled={readOnly} />
            </span>
          )}
          {items.length > 0 && (
            <span className={`${flow ? 'ms-2 ' : 'ms-auto '}h-1 w-16 overflow-hidden rounded-full bg-sunken max-md:hidden`} aria-hidden="true" data-subtask-progress>
              <span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
            </span>
          )}
          {/* The share as a percentage after the bar (task-progress D3), in a fixed width so the bar never moves. */}
          {items.length > 0 && <span className="w-9 shrink-0 text-end tabular-nums text-faint max-md:hidden" data-subtask-percent><ReadAs label={t('{n}% done', { n: pct })}>{`${pct}%`}</ReadAs></span>}
        </div>
      )}
      <ul className={`empty:hidden ${boxed ? 'pb-1' : ''}`} aria-label={t('Subtasks')} data-subtasks-list="open" {...order.listProps}
        onKeyDownCapture={(e) => {
          // Alt+Up or Down on a handle can move the current step behind Show later (PR 165 review).
          if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && (e.target as HTMLElement).closest('[data-move-handle]')) refocus.current = { list: 'open', index: 0, handle: true, at: Date.now() }
        }}>
        {order.list.map((c, i) => (showLater || !waiting(c) ? subtaskRow(c, (el) => { order.rows.current[i] = el }) : null))}
      </ul>
      {order.list.some(waiting) && (
        <SectionToggle open={showLater} onToggle={() => showLaterSubtasks.set(!showLater)} boxed={boxed} count={order.list.filter(waiting).length}
          label={showLater ? t('Hide later') : t('Show later')} data-subtasks-later-toggle="" />
      )}
      {done.length > 0 && (
        <div data-subtasks-completed>
          <SectionToggle open={showDone} onToggle={() => showCompletedSubtasks.set(!showDone)} boxed={boxed} count={done.length}
            label={showDone ? t('Hide completed') : t('Show completed')} data-subtasks-completed-toggle="" />
          {showDone && <ul className={boxed ? 'pb-1' : undefined} aria-label={t('Completed')} data-subtasks-list="done">{done.map((c) => subtaskRow(c))}</ul>}
        </div>
      )}
      <span role="status" aria-live="polite" className="sr-only">{order.announce}</span>
      {!readOnly && add && <div className={boxed ? 'border-t border-soft px-2' : undefined}><AddSubtask parent={task} /></div>}
    </section>
  )
}

/** Shows or hides a folded part of the Subtasks (later steps, completed ones), with how many it holds. */
function SectionToggle({ open, onToggle, boxed, count, label, ...rest }: { open: boolean; onToggle: () => void; boxed: boolean; count: number; label: string } & Record<`data-${string}`, string>) {
  return (
    <button type="button" aria-expanded={open} onClick={onToggle} {...rest}
      className={`flex min-h-8 w-full items-center gap-1 rounded-control text-start text-meta text-muted hover:bg-sunken pointer-coarse:min-h-11 dark:hover:bg-raised ${boxed ? 'mx-1 px-2' : 'px-1'}`}>
      <Icon name={open ? 'chevron-down' : 'chevron-right'} size="xs" />
      {label}{' '}
      <span className="tabular-nums text-faint">{count}</span>
    </button>
  )
}

/** "Add subtask" field: creates on Enter and stays focused for the next entry; a long title wraps (LineField). */
export function AddSubtask({ parent }: { parent: Task }) {
  const [value, setValue] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)
  // Read as quick add reads a line, in the parent's project (subtask-line-tokens).
  const tokens = useLineTokens({ field: ref, value, onValue: setValue, projectId: parent.project_id, projectFixed: t('A subtask stays in its parent’s project') })
  async function submit(e: FormEvent) {
    e.preventDefault()
    const input = await tokens.take()
    if (!input) return
    setValue('')
    await createSubtask(parent.id, input)
    ref.current?.focus()
  }
  // A pasted list (paste-to-tasks D7): one subtask per line, unparsed, in one batch with one Undo.
  const paste = usePasteOffer({
    field: ref,
    kind: 'subtasks',
    onConfirm: async (lines) => {
      const added = await addTasksUndoable(subtaskInputs(parent, lines), { subtasks: true })
      showBulkToast(added.label, added.undoId)
      ref.current?.focus()
    },
    onPasteAsLine: (text) => { tokens.change(text); ref.current?.focus() },
  })
  return (
    // The plus keeps to the field's first line when the title wraps: its box is one line of
    // the field (28 px; 44 px on a touch screen, where a field is at least 44 px tall and
    // its padding keeps one line in the middle, as the one-line input had it).
    <form onSubmit={(e) => void submit(e)} className="flex min-h-8 items-start gap-2 px-1 py-0.5 pointer-coarse:min-h-11 pointer-coarse:py-0" data-add-subtask>
      <span className="flex h-7 w-5 shrink-0 items-center justify-center text-faint pointer-coarse:h-11"><Icon name="plus" size="xs" /></span>
      <span className="relative min-w-0 flex-1">
        <LineField
          ref={ref}
          className="rounded-chip bg-transparent py-1 text-body text-default placeholder:text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-focus/30 pointer-coarse:py-3"
          placeholder={t('Add a subtask')}
          aria-label={t('Add subtask')}
          value={value}
          onValue={tokens.change}
          {...tokens.field}
          onPaste={paste.onPaste}
          onKeyDown={(e) => { if (tokens.keys(e)) return; if (e.key === 'Escape') e.currentTarget.blur() }}
        />
        {tokens.list}
        {tokens.preview}
      </span>
      {paste.offer}
    </form>
  )
}

function SubtaskRow({ children, rowRef, ticked, className, ...props }: {
  task: Task; enabled: boolean; onSelect: () => void; onSchedule: () => void; onComplete: () => void
  children: ReactNode; className: string; ticked: boolean; rowRef?: (el: HTMLLIElement | null) => void
}) {
  const swipe = useRowSwipe(props)
  return <li ref={rowRef} data-subtask-row={props.task.id} data-drag-id="task-row" data-ticked={ticked || undefined}
    className={`${className} relative ${ticked ? 'bg-accent-soft' : ''}`} data-swipe-enabled={props.enabled || undefined}
    onPointerDown={e => { if (!(e.target as Element).closest('[data-move-handle]')) swipe.onPointerDown(e) }}>
    {swipe.layers}
    {children}
  </li>
}
