// An internal link as it reads in rendered Markdown and in the editor (OpenSpec
// change note-links, D2, D4, D7). Lazy chunk: Markdown loads it on its first
// internal link, the editor's link node with the editor.
import type { MouseEvent, ReactNode } from 'react'
import { t } from '../lib/i18n'
import { useHabitsEnabled } from '../lib/habitPrefs'
import { PRIORITY_RING } from '../lib/priority'
import { useRefTarget } from '../lib/refTarget'
import type { TargetKind } from '../lib/noteLinkGrammar'
import { Icon, type IconName } from '../ui'
import { openTaskPanel } from './panel'
import { navigate } from './router'

type RefKind = TargetKind

/** Opens the target of an internal link in place (note-links D7): a task's panel or page, a project, a note. */
// While a modal holds a task detail (the slot dialog), a link inside it opens through that modal:
// a task of its own is selected there; anything else waits for it to close (its note saved first).
type RefOpener = (kind: RefKind, id: string, go: () => void) => void
let opener: RefOpener | null = null
export function setRefOpener(fn: RefOpener): () => void {
  opener = fn
  return () => { if (opener === fn) opener = null }
}

export function openRef(kind: RefKind, id: string): void {
  const go = () => {
    if (kind === 'task') openTaskPanel(id)
    else if (kind === 'person') navigate({ view: 'people', id })
    else if (kind === 'goal') navigate({ view: 'goals', id })
    else if (kind === 'stat') navigate({ view: 'goals', tab: 'stats', stat: id })
    else if (kind === 'measure') navigate({ view: 'goals', tab: 'measures', measure: id })
    else if (kind === 'activity') navigate({ view: 'habits', tab: 'activities', activity: id })
    else navigate(kind === 'note' ? { view: 'notes', id } : { view: 'project', id })
  }
  if (opener) opener(kind, id, go)
  else go()
}

// note-links-goals: the marks of the Goals sidebar's tabs, and Activities'.
const REF_ICON: Record<RefKind, IconName> = { note: 'notebook-pen', task: 'circle-check-big', project: 'folder', person: 'user-round', goal: 'flag', stat: 'chart-column', measure: 'trending-up', activity: 'activity' }

/**
 * An internal link as it reads everywhere (note-links D2): the item's icon and
 * title; muted, not a link, when `title` is null (D4). `onOpen` opens it in place.
 */
export function RefChip({ kind, id, title, label, done, habit, priority, onOpen, tabIndex }: { kind: RefKind; id: string; title: ReactNode | null; label: ReactNode; done?: boolean; habit?: boolean; priority?: number; onOpen?: (e: MouseEvent) => void; tabIndex?: number }) {
  if (title === null) return <span className="note-ref" data-ref={kind} data-ref-state="muted"><Icon name={REF_ICON[kind]} size="xs" />{label}</span>
  // A task's circle, shown only when the link is a whole line (live-task-lines D1, D2): ticking it completes the task.
  const check = kind === 'task' && !habit && <TaskLineCheck id={id} done={!!done} priority={priority ?? 4} title={typeof title === 'string' ? title : typeof label === 'string' ? label : ''} />
  return (
    <>{check}<a href={`?${kind}=${id}`} className="note-ref" data-ref={kind} data-ref-state={done ? 'done' : 'live'} tabIndex={tabIndex}
      onClick={onOpen ?? ((e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); openRef(kind, id) })}>
      {habit ? <HabitMark done={done} /> : <Icon name={REF_ICON[kind]} size="xs" label={done ? t('Done') : undefined} />}{title}
    </a></>
  )
}

/**
 * The circle of a task line (live-task-lines D2): the same circle as a task row's, at the
 * line's start; it completes or reopens the task with the row's feedback and one Undo.
 * Hidden by CSS unless the link is the whole line (`.task-line`).
 */
function TaskLineCheck({ id, done, priority, title }: { id: string; done: boolean; priority: number; title: string }) {
  return (
    <button type="button" className="note-ref-check" data-task-line-check={id} aria-pressed={done}
      aria-label={done ? t('Reopen {title}', { title }) : t('Complete {title}', { title })}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); void import('./undoable').then((m) => m.completeWithUndo(id, !done)) }}>
      <span data-check-mark className={`flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors duration-(--duration-ui) ${done ? 'bg-faint border-input text-on-accent' : `${PRIORITY_RING[priority] ?? PRIORITY_RING[4]} hover:bg-success-soft`}`}>
        {done && <Icon name="check" size="xs" />}
      </span>
    </button>
  )
}

/** A habit's link (habit-notes D4): the habit mark while Habits is on, the task mark otherwise. Only habit links read the switch. */
function HabitMark({ done }: { done?: boolean }) {
  const on = useHabitsEnabled()
  return <Icon name={on ? 'leaf' : REF_ICON.task} size="xs" label={done ? t('Done') : undefined} />
}

/** A link to a task, note, project or person, read from the device's rows. */
export default function RefLink({ kind, id, children }: { kind: RefKind; id: string; children: ReactNode }) {
  const live = useRefTarget(kind, id)
  return <RefChip kind={kind} id={id} title={live === undefined ? children : live?.title ?? null} done={live?.done} habit={live?.habit} priority={live?.priority} label={children} />
}

