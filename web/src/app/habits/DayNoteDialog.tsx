// A day's note (OpenSpec change habit-notes, design D2, D3): the note of the day's
// occurrence record in the task notes editor, so it is formatted, linked, searched,
// encrypted and merged as any task note. A day without a record asks for its state
// first (Done, Tiny version, Skipped), then opens the note of the record it wrote.
// A measured habit's kept day has its number above the note (habit-measure D3).
import { useState } from 'react'
import { composing } from '../../lib/composeKey'
import { formatDate } from '../../lib/dates'
import { habitCheckDay } from '../../lib/habitDay'
import { measureUnit, pieceFor } from '../../lib/habits'
import { t } from '../../lib/i18n'
import { TaskNotes } from '../task-detail/TaskDetail'
import { useTasksOfEveryWorkspace } from '../../lib/liveTasks'
import { occurrenceId } from '../../lib/ids'
import { Button, Dialog, Field, Input } from '../../ui'
import { showUndoToast } from '../bulk/toastStore'
import type { Task } from '../../lib/types'
import { act } from '../actionError'
import { useToday } from '../useViews'
import { dayNote, type DayNoteTarget } from './dayNoteStore'
import { pickDay } from './habitUndo'
import { useSoleHost } from './soleHost'


/** The open day's note, if any; rendered once by each screen that offers Note. */
export function DayNoteHost() {
  const target = dayNote.use()
  const mine = useSoleHost('DayNoteHost')
  return target && mine ? <DayNoteDialog {...target} onClose={() => dayNote.set(null)} /> : null
}

export function DayNoteDialog({ seriesId, date: displayDate, occurrenceDate, source, onClose }: DayNoteTarget & { onClose: () => void }) {
  // Every workspace's: a goal's plan shows check-ins of habits in other workspaces too (PR 192 review).
  const tasks = useTasksOfEveryWorkspace()
  const today = useToday()
  const series = tasks?.find((x) => x.id === seriesId)
  if (!tasks || !series) return null
  const date = source === 'today' ? habitCheckDay(series, displayDate, tasks) : occurrenceDate ?? displayDate
  if (!date) return null
  const piece = pieceFor(series, tasks, date)
  const record = tasks.find((x) => x.id === occurrenceId(piece.id, date) && !x.deleted_at && x.completed_at)
  const title = `${series.title || t('Untitled')} · ${formatDate(displayDate, 'full', undefined, today)}`
  return (
    <Dialog title={title} onClose={onClose} size="md" testId="day-note">
      {record ? (
        <>
          {measureUnit(series) !== null && !record.skipped && <DayValue key={record.id} record={record} unit={measureUnit(series)!} />}
          <TaskNotes task={record} readOnly={false} />
        </>
      ) : (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('How did the day go?')} data-day-note-state>
          <Button size="sm" variant="secondary" icon="check" onClick={() => act(pickDay(seriesId, date, 'done'))}>{t('Done')}</Button>
          <Button size="sm" variant="secondary" icon="circle" onClick={() => act(pickDay(seriesId, date, 'tiny'))}>{t('Tiny version')}</Button>
          <Button size="sm" variant="secondary" icon="minus" onClick={() => act(pickDay(seriesId, date, 'skipped'))}>{t('Skipped')}</Button>
          <Button size="sm" variant="secondary" icon="x" onClick={() => act(pickDay(seriesId, date, 'failed'))}>{t('Failed')}</Button>
        </div>
      )}
    </Dialog>
  )
}

/**
 * A kept day's number (habit-measure D3): Enter or leaving the field saves it with one Undo; empty clears it.
 * Until the person types, the field follows the stored number (sync, Undo); only a local edit is saved.
 */
function DayValue({ record, unit }: { record: Task; unit: string }) {
  const stored = record.habit_value == null ? '' : String(record.habit_value)
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? stored
  const save = () => {
    if (draft === null || draft === stored) {
      setDraft(null)
      return
    }
    setDraft(null)
    const raw = draft.trim().replace(',', '.')
    const value = raw === '' ? null : Number(raw)
    if (value !== null && !Number.isFinite(value)) return
    act((async () => {
      const { setDayValue } = await import('../../lib/habitActions')
      const r = await setDayValue(record.id, value)
      if (r?.entry) showUndoToast(r.label, r.entry.id)
    })())
  }
  const label = unit.trim() ? unit.trim()[0].toLocaleUpperCase() + unit.trim().slice(1) : t('Value')
  return (
    <Field label={label} className="mb-3">
      <Input value={text} inputMode="decimal" className="w-32 tabular-nums" onChange={(e) => setDraft(e.target.value)} onBlur={save}
        onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter') { e.preventDefault(); save() } }} data-day-value-field />
    </Field>
  )
}
