// Log an amount on a day, or change a day's total (OpenSpec change activities,
// D6): a long press, right-click or the context-menu key on a row or chip opens it.
import { useState, type FormEvent } from 'react'
import { logActivity, setDayTotal } from '../../../lib/activityActions'
import { servingOf } from '../../../lib/activities'
import { fitsTextValue } from '../../../lib/docfields'
import { t } from '../../../lib/i18n'
import type { Task } from '../../../lib/types'
import { Button, Dialog, DialogFooter, ErrorText, Field, Input, Textarea } from '../../../ui'
import { act } from '../../actionError'
import { showUndoToast } from '../../bulk/toastStore'
import { readAmount } from './ActivityForm'

export type LogMode = { kind: 'add' } | { kind: 'total'; date: string; total: number }

export function LogDialog({ activity, mode, today, onClose }: { activity: Task; mode: LogMode; today: string; onClose: () => void }) {
  const total = mode.kind === 'total'
  const [text, setText] = useState(total ? String(mode.total) : String(servingOf(activity)))
  const [date, setDate] = useState(total ? mode.date : today)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string>()
  function submit(e: FormEvent) {
    e.preventDefault()
    const n = readAmount(text)
    if (n === null || (!total && n <= 0)) return setError(total ? t('Enter zero or more') : t('Enter an amount greater than zero'))
    if (!fitsTextValue(note.trim())) return setError(t('Shorten the note before saving.'))
    if (!date || date > today) return setError(t('Choose today or an earlier day'))
    act((total ? setDayTotal(activity.id, date, n, { today }) : logActivity(activity.id, { add: n }, { date, today, note })).then((r) => {
      if (r) showUndoToast(r.label, r.entry.id)
      onClose()
    }))
  }
  const unit = activity.habit_unit ?? ''
  return (
    <Dialog title={total ? t('{title} total', { title: activity.title }) : t('Log {title}', { title: activity.title })} onClose={onClose} placement="sheet" testId="activity-log">
      <form className="space-y-4" onSubmit={submit} data-activity-log-form>
        <div className="grid grid-cols-2 gap-3">
          <Field label={unit ? t('Amount ({unit})', { unit }) : t('Amount')}>
            <Input autoFocus inputMode="decimal" value={text} onChange={(e) => { setText(e.target.value); setError(undefined) }} aria-invalid={!!error || undefined} data-activity-amount />
          </Field>
          <Field label={t('Day')}><Input type="date" required max={today} value={date} disabled={total} onChange={(e) => setDate(e.target.value)} data-activity-date /></Field>
        </div>
        {!total && <Field label={t('Note')}>
          <Textarea rows={3} value={note} onChange={(e) => { setNote(e.target.value); setError(undefined) }} data-activity-note />
        </Field>}
        {error && <ErrorText>{error}</ErrorText>}
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" data-activity-log-save>{total ? t('Save') : t('Log')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
