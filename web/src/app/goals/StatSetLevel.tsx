// Set an effort stat's level by hand (fork change stat-set): a day and a level from
// 0 to 100; the level reads that from the day, then fades back to the baseline.
import { useState, type FormEvent } from 'react'
import { t } from '../../lib/i18n'
import { setStatLevel } from '../../lib/statActions'
import { Button, Dialog, Field, Input } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'

export function StatSetLevel({ statId, level, today, trigger, onClose }: {
  statId: string
  /** The level now, which the field starts at. */
  level: number
  today: string
  trigger: HTMLElement | null
  onClose: () => void
}) {
  const [date, setDate] = useState(today)
  const [text, setText] = useState(String(Math.round(level)))
  const [error, setError] = useState<string>()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const value = Number(text.trim().replace(',', '.'))
    if (!text.trim() || !Number.isFinite(value) || value < 0 || value > 100) return setError(t('Enter a level from 0 to 100'))
    if (!date || date > today) return setError(t('Choose today or an earlier day'))
    act(setStatLevel(statId, date, value).then((undo) => {
      showUndoToast(t('Set the level to {level}', { level: String(Math.round(value)) }), undo)
      onClose()
    }))
  }
  return (
    <Dialog title={t('Set level')} trigger={trigger} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3" data-stat-set-level>
        <Field label={t('Level')} error={error}>
          <Input autoFocus inputMode="decimal" value={text} onChange={(e) => { setText(e.target.value); setError(undefined) }} aria-invalid={!!error || undefined} data-stat-set-value />
        </Field>
        <Field label={t('Date')}>
          <Input type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} data-stat-set-date />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" size="sm" variant="primary" data-stat-set-save>{t('Set')}</Button>
        </div>
      </form>
    </Dialog>
  )
}
