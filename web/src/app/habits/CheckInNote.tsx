// "How did it go?" (OpenSpec change habit-notes, design D2): one quiet line that opens
// in place after a check-in, on the Habits screen, the habit's page and under the
// Today strip. Focus stays where it was; Tab reaches the line. Enter saves the text as
// the day's note in its own batch (Undo keeps the check-in), Escape or leaving the
// line writes nothing. On a touch screen it is "Add a note" first, so a check-in
// stays one tap and the keyboard opens only when asked for.
// A measured habit (habit-measure D2) has a number field named for its unit before
// the note, shown at once on every screen: Enter in either field saves both.
import { useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { t } from '../../lib/i18n'
import { useResetOnChange } from '../../lib/useResetOnChange'
import { Button, Input, useMediaQuery } from '../../ui'
import { act } from '../actionError'
import { closeNote, usePendingNote } from './checkInNoteStore'
import { showUndoToast } from '../bulk/toastStore'
import { composing } from '../../lib/composeKey'

/** The unit as a field name: "pages" reads "Pages"; no unit reads "Value". */
function unitLabel(unit: string): string {
  const u = unit.trim()
  return u ? u[0].toLocaleUpperCase() + u.slice(1) : t('Value')
}

export function CheckInNote({ seriesId, title, measure = null, className = '' }: { seriesId: string; title: string; measure?: string | null; className?: string }) {
  const pending = usePendingNote(seriesId)
  const coarse = useMediaQuery('(pointer: coarse)')
  const [asked, setAsked] = useState(false)
  const [text, setText] = useState('')
  const [number, setNumber] = useState('')
  const field = useRef<HTMLInputElement>(null)
  useResetOnChange([pending?.key], () => { setAsked(false); setText(''); setNumber('') })
  if (!pending) return null
  const name = t('How did it go? {title}', { title })
  const measured = measure !== null

  const save = () => {
    const note = text.trim()
    const raw = number.trim().replace(',', '.')
    const value = raw === '' ? null : Number(raw)
    closeNote()
    if (measured && value !== null && Number.isFinite(value)) act(valueWithUndo(pending.recordId, value, note))
    else if (note) act(noteWithUndo(pending.recordId, note))
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (composing(e)) return
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeNote(); return }
    if (e.key !== 'Enter') return
    e.preventDefault()
    save()
  }
  // Leaving the line writes nothing; moving between its fields keeps it open.
  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) closeNote()
  }

  const numberField = measured && (
    <Input value={number} inputMode="decimal" placeholder={unitLabel(measure)} aria-label={t('{unit} for {title}', { unit: unitLabel(measure), title })}
      onChange={(e) => setNumber(e.target.value)} onKeyDown={onKeyDown}
      className="h-8 w-24 shrink-0 text-meta tabular-nums" data-value-line />
  )

  if (coarse && !asked) {
    return (
      <div className={`flex items-center gap-2 ${className}`} data-check-in-note={seriesId} onBlur={measured ? onBlur : undefined}>
        {numberField}
        <Button size="sm" variant="ghost" icon="pencil" onClick={() => { setAsked(true); requestAnimationFrame(() => field.current?.focus()) }} data-add-note>
          {t('Add a note')}
        </Button>
      </div>
    )
  }
  return (
    <div className={`flex items-center gap-2 ${className}`} data-check-in-note={seriesId} onBlur={onBlur}>
      {numberField}
      <Input ref={field} value={text} maxLength={500} placeholder={t('How did it go?')} aria-label={name}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        className="h-8 text-meta" data-note-line />
    </div>
  )
}

/** Save a day's note with the Undo toast (habit-notes D2): its own batch, so Undo keeps the check-in. */
async function noteWithUndo(recordId: string, text: string): Promise<void> {
  const { setDayNote } = await import('../../lib/habitActions')
  const r = await setDayNote(recordId, text)
  if (r?.entry) showUndoToast(r.label, r.entry.id)
}

/** Save a day's number, and its note when typed, with the Undo toast (habit-measure D2): one batch, Undo keeps the check-in. */
async function valueWithUndo(recordId: string, value: number, note: string): Promise<void> {
  const { setDayValue } = await import('../../lib/habitActions')
  const r = await setDayValue(recordId, value, note || undefined)
  if (r?.entry) showUndoToast(r.label, r.entry.id)
}
