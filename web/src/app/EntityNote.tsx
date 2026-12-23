// A pinned note at the top of a page: a project's note (OpenSpec change
// project-notes, design D4) and a goal's description (goal-description, D2). The
// Markdown projection at rest, the notes editor in place when it is opened; long
// notes fold after about eight lines, a per-device preference in Dexie meta that
// is never synced. The caller owns whether it is being edited (its shortcut and
// "Add" actions open it) and who may edit it.
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { lazy } from '../lib/lazy'
import { IconButton, useMediaQuery } from '../ui'
import { setNoteFolded, useNoteFolded, type FoldingNote } from '../lib/localData'
import { t } from '../lib/i18n'
import { OUTLINE_MIN } from '../lib/noteOutline'
import { Markdown } from './Markdown'
import type { OutlineEntry } from './editor/NoteOutline'


const NotesEditor = lazy(() => import('./NotesEditor'))
// The outline of a rendered note (note-outline), fetched only for a note with headings: the first load is unchanged.
const OutlineButton = lazy(() => import('./editor/NoteOutline').then((m) => ({ default: m.OutlineButton })))

/** The rendered note's top-level headings of levels 1 to 3 (not in quotes, lists or tables). */
function noteHeadings(el: HTMLElement): HTMLElement[] {
  return [...el.querySelectorAll<HTMLElement>('[data-heading-level="1"], [data-heading-level="2"], [data-heading-level="3"]')].filter((h) => !h.parentElement?.closest('blockquote, li, table'))
}

/** Folded height: about eight lines of body text. */
const FOLD_PX = 8 * 22

export interface EntityNoteProps {
  entity: FoldingNote
  row: { id: string; description?: string; notes_doc?: string; _clock?: unknown }
  editable: boolean
  editing: boolean
  onEditingChange: (editing: boolean) => void
  /** The section's accessible name ("Project note", "Goal description"). */
  label: string
  /** The rendered note's name as a button for an editor ("Edit the project note (Shift+P)"). */
  editLabel: string
  /** The data attribute the section carries (`data-project-note`, `data-goal-note`). */
  dataKey: 'data-project-note' | 'data-goal-note'
  /** Re-measure when this changes (a project's membership arriving). */
  measureKey?: unknown
}

export function EntityNote({ entity, row, editable, editing, onEditingChange: setEditing, label, editLabel, dataKey, measureKey }: EntityNoteProps) {
  const folded = useNoteFolded(entity, row.id)
  const [tall, setTall] = useState(false)
  const [heads, setHeads] = useState<OutlineEntry[]>([])
  const [outlineOpen, setOutlineOpen] = useState(false)
  // The note's Markdown for a viewer, until the page closes (note-markdown-source).
  const [sourceShown, setSourceShown] = useState(false)
  const coarse = useMediaQuery('(pointer: coarse)')
  const body = useRef<HTMLDivElement>(null)
  const note = row.description ?? ''
  // Editing ends when the person leaves the note, as in Apple Notes: a completed click or tap elsewhere,
  // or focus moving out (Tab, a shortcut's dialog). What the editor opens itself (More formatting, a link)
  // is not leaving: React delivers its events, portalled or not, to the note's section (`own`).
  // A click or focus is seen in capture, so a control that stops it still counts, and decided once its own
  // handlers have run, so it gets its click before the note folds; a touch scroll that starts outside
  // (no click) leaves the note open, and focus moving out during a press waits for that click.
  const own = useRef({ press: false, focus: false })
  useEffect(() => {
    if (!editing) return
    // Whatever the editor did while opening (it focuses itself) is not this listener's to judge.
    own.current = { press: false, focus: false }
    let pressing = false
    let decide: ReturnType<typeof setTimeout> | undefined
    // The click or press that opened the editor is still on its way up when this runs: not leaving.
    const since = performance.now()
    // Focus moving during any press waits: a primary press for its click, a secondary one (which has no
    // click and never leaves the note) for its release; the next focus after that is judged as usual.
    const down = (e: PointerEvent) => { pressing = true; if (e.button === 0) own.current.press = false }
    const up = () => { pressing = false }
    const click = (e: MouseEvent) => {
      pressing = false
      if (e.button !== 0 || e.timeStamp < since) return
      clearTimeout(decide)
      decide = setTimeout(() => {
        if (!own.current.press) setEditing(false)
        own.current.press = false
      })
    }
    // Focus too is seen in capture (an overlay such as the command palette stops it at its root) and
    // decided once React's handlers, the note's ownership among them, have run.
    let decideFocus: ReturnType<typeof setTimeout> | undefined
    const focus = () => {
      // Each focus is judged on its own: the note's capture handler runs after this and marks it, so a
      // focus inside during a press leaves no stale mark for the next one.
      own.current.focus = false
      if (pressing) return
      clearTimeout(decideFocus)
      decideFocus = setTimeout(() => {
        const mine = own.current.focus
        own.current.focus = false
        if (!mine) setEditing(false)
      })
    }
    document.addEventListener('pointerdown', down, true)
    // A release without a click (a menu row that removes itself on mousedown) still ends the press;
    // the release itself decides nothing, the click does.
    document.addEventListener('pointerup', up, true)
    document.addEventListener('pointercancel', up, true)
    document.addEventListener('click', click, true)
    document.addEventListener('focusin', focus, true)
    return () => {
      clearTimeout(decide)
      clearTimeout(decideFocus)
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('pointerup', up, true)
      document.removeEventListener('pointercancel', up, true)
      document.removeEventListener('click', click, true)
      document.removeEventListener('focusin', focus, true)
    }
  }, [editing, setEditing])

  useLayoutEffect(() => {
    const el = body.current
    setTall(!!el && el.scrollHeight > FOLD_PX + 24)
    const next = el ? noteHeadings(el).map((h) => ({ level: Number(h.dataset.headingLevel) as OutlineEntry['level'], text: h.textContent?.trim() ?? '' })) : []
    setHeads((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [note, editing, measureKey])
  // A heading chosen in the rendered note's outline (note-outline D3): unfolded, scrolled to the top and focused.
  const goTo = (i: number) => {
    if (folded) void setNoteFolded(entity, row.id, false)
    requestAnimationFrame(() => {
      const h = body.current ? noteHeadings(body.current)[i] : undefined
      if (!h) return
      h.tabIndex = -1
      h.scrollIntoView?.({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      h.focus({ preventScroll: true })
    })
  }

  if (editing) {
    return (
      // Edited where it is read: no frame, the text stays put, the caret says it is being edited.
      <section aria-label={label} className="entity-note mb-4" {...{ [dataKey]: 'editing' }}
        onPointerDownCapture={() => { own.current.press = true }} onClickCapture={() => { own.current.press = true }} onFocusCapture={() => { own.current.focus = true }}>
        <Suspense fallback={<p className="text-meta text-faint">{t('Loading the editor…')}</p>}>
          <NotesEditor note={{ ...row, entity } as React.ComponentProps<typeof NotesEditor>['note']} readOnly={false} autoFocus onEscape={() => setEditing(false)} />
        </Suspense>
      </section>
    )
  }

  // An empty note is no row at all: the page's actions offer to add one (header-diet).
  if (!note.trim()) return null

  const clipped = tall && folded && !sourceShown
  const outlined = heads.length >= OUTLINE_MIN && !sourceShown
  // A viewer's way to the source (note-markdown-source "Viewer"); an editor has it in the editor.
  const sourceButton = !editable && !coarse
  const corner = (outlined ? 1 : 0) + (sourceButton ? 1 : 0)
  return (
    <section aria-label={label} className="mb-4" {...{ [dataKey]: clipped ? 'folded' : 'open' }}>
      {/* The corner's width as a variable, so the note's text leaves the corner its room
          (copy-code-block); a code block's Copy button stays at the block's own corner. */}
      <div className="notes-frame" data-outline={outlined ? 'menu' : undefined} data-corner={corner || undefined}
        style={corner ? { '--notes-corner': `${corner * 2.25}rem` } as React.CSSProperties : undefined}>
        {corner > 0 && (
          <div className="notes-corner">
            {outlined && <Suspense fallback={null}><OutlineButton items={heads} current={-1} onGo={goTo} open={outlineOpen} onOpenChange={setOutlineOpen} /></Suspense>}
            {sourceButton && <IconButton icon="code" size="sm" label={t('Show Markdown source')} aria-pressed={sourceShown} className="ui-reveal source-toggle" onClick={() => setSourceShown(!sourceShown)} data-notes-source-toggle="" />}
          </div>
        )}
        {sourceShown
          ? <textarea readOnly className="notes-source" value={note} rows={note.split('\n').length} aria-label={t('Markdown source of the note')} data-notes-source style={{ paddingInlineEnd: `${corner * 2.25}rem` }} />
          : <div ref={body} className={`overflow-hidden text-body ${editable ? 'cursor-text rounded-control hover:bg-sunken dark:hover:bg-raised' : ''}`}
          style={{ ...(clipped ? { maxHeight: FOLD_PX } : {}), ...(corner ? { paddingInlineEnd: `${corner * 2.25}rem` } : {}) }}
          {...(editable ? {
            role: 'button', tabIndex: 0, 'aria-label': editLabel,
            onClick: (e: React.MouseEvent) => { if (!(e.target as HTMLElement).closest('a')) setEditing(true) },
            onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); setEditing(true) } },
          } : {})}>
          <Markdown source={note} />
        </div>}
        {clipped && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-canvas" aria-hidden />}
      </div>
      {tall && (
        <button type="button" className="mt-1 text-meta text-muted hover:text-default hover:underline" aria-expanded={!folded}
          onClick={() => void setNoteFolded(entity, row.id, !folded)}>
          {folded ? t('Show more') : t('Show less')}
        </button>
      )}
    </section>
  )
}
