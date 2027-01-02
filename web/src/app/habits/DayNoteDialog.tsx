// A day's note (OpenSpec change habit-notes, design D2, D3): the note of the day's
// occurrence record in the task notes editor, so it is formatted, linked, searched,
// encrypted and merged as any task note. A day without a record asks for its state
// first (Done, Tiny version, Skipped), then opens the note of the record it wrote.
// A measured habit's kept day has its number above the note (habit-measure D3).
import { useState } from 'react'
import { composing } from '../../lib/composeKey'
import { formatDate } from '../../lib/dates'
import { habitCheckDay } from '../../lib/habitDay'
import { isAvoidHabit, measureUnit, pieceFor } from '../../lib/habits'
import type { DayChoice } from '../../lib/habitLog'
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
import { CheckInActivities } from './CheckInActivities'
import { useSoleHost } from './soleHost'


/** The open day's note, if any; rendered once by each screen that offers Note. */
export function DayNoteHost() {
  const target = dayNote.use()
  const mine = useSoleHost('DayNoteHost')
  return target && mine ? <DayNoteDialog {...target} onClose={() => dayNote.set(null)} /> : null
}

export function DayNoteDialog({ seriesId, date: displayDate, occurrenceDate, source, recordId, onClose }: DayNoteTarget & { onClose: () => void }) {
  // Every workspace's: a goal's plan shows check-ins of habits in other workspaces too (PR 192 review).
  const tasks = useTasksOfEveryWorkspace()
  const today = useToday()
  const series = tasks?.find((x) => x.id === seriesId)
  if (!tasks || !series) return null
  const date = source === 'today' ? habitCheckDay(series, displayDate, tasks) : occurrenceDate ?? displayDate
  if (!date) return null
  // A plan's check-in names its record: after "This and following" it can stay on the first piece (PR 192 review).
  const piece = pieceFor(series, tasks, date)
  const rid = recordId ?? occurrenceId(piece.id, date)
  // A finite habit's last check-in completes the series itself, with no record (PR 218 review): the
  // dialog then shows its activities only, since the series' own notes are the habit's, not the day's.
  const record = tasks.find((x) => x.id === rid && !x.deleted_at && x.completed_at)
    ?? (!recordId && piece.completed_at && !piece.deleted_at && piece.due?.date === date ? piece : undefined)
  const pick = (choice: DayChoice) => act(recordId ? pickPlanned(recordId, choice) : pickDay(seriesId, date, choice))
  const title = `${series.title || t('Untitled')} · ${formatDate(displayDate, 'full', undefined, today)}`
  return (
    <Dialog title={title} onClose={onClose} size="md" testId="day-note">
      {record ? (
        <>
          {record !== piece && measureUnit(series) !== null && !record.skipped && !record.slipped && !record.failed && <DayValue key={record.id} record={record} unit={measureUnit(series)!} />}
          {record !== piece && <TaskNotes task={record} readOnly={false} />}
          {!record.skipped && !record.slipped && !record.failed && <CheckInActivities record={record} date={displayDate} tasks={tasks} today={today} />}
        </>
      ) : (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('How did the day go?')} data-day-note-state>
          {isAvoidHabit(series) ? <Button size="sm" variant="secondary" icon="x" onClick={() => pick('slipped')}>{t('Slipped')}</Button> : <>
            <Button size="sm" variant="secondary" icon="check" onClick={() => pick('done')}>{t('Done')}</Button>
            <Button size="sm" variant="secondary" icon="circle" onClick={() => pick('tiny')}>{t('Tiny version')}</Button>
          </>}
          <Button size="sm" variant="secondary" icon="minus" onClick={() => pick('skipped')}>{t('Skipped')}</Button>
          {!isAvoidHabit(series) && <Button size="sm" variant="secondary" icon="x" onClick={() => pick('failed')}>{t('Failed')}</Button>}
        </div>
      )}
    </Dialog>
  )
}

/** A plan's check-in's state, written to that record as its menu does (goal-plan-check-ins). */
async function pickPlanned(recordId: string, choice: DayChoice): Promise<void> {
  const { setPlannedDay } = await import('../../lib/goalPlanActions')
  const r = await setPlannedDay(recordId, choice)
  if (r) showUndoToast(r.label, r.entry?.id ?? null)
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
