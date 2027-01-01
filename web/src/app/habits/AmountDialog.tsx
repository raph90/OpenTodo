// Set amount (OpenSpec change habit-targets, design D2): the day's exact amount of
// an amount habit. The device writes its own tally as the amount minus what the
// other devices counted, never below zero, and the check-in follows the amount.
// A habit that asks how much (habit-ask-amount D1) opens it to add to the day
// instead, prefilled with the step, as Add N does, so two devices offline add up.
import { logicalToday } from '../../lib/dates'
import { useState, type FormEvent } from 'react'
import { checkInWithActivities } from '../../lib/checkInActivities'
import { changeAmount } from '../../lib/habitActions'
import { settledHere } from '../../lib/habitTouched'
import { useHabitReadingFields } from '../../lib/habitReadingActions'
import { uuid } from '../../lib/ids'
import { parseMeasure } from '../../lib/measures'
import { habitStep } from '../../lib/habits'
import { formatDate } from '../../lib/dates'
import { currentLocale, t } from '../../lib/i18n'
import { useLiveTasks } from '../../lib/liveTasks'
import { Button, Dialog, DialogFooter, ErrorText, Field, Input } from '../../ui'
import { actionErrorMessage } from '../actionError'
import { useToday } from '../useViews'
import { amountTarget } from './amountStore'
import { amountChangeToast } from './habitUndo'
import { useSoleHost } from './soleHost'

export function AmountHost() {
  const target = amountTarget.use()
  const mine = useSoleHost('AmountHost')
  return target && mine ? <AmountDialog key={`${target.seriesId}:${target.date}:${!!target.add}`} seriesId={target.seriesId} date={target.date} add={target.add} onClose={() => amountTarget.set(null)} /> : null
}

export function AmountDialog({ seriesId, date, add = false, onClose }: { seriesId: string; date: string; add?: boolean; onClose: () => void }) {
  const series = useLiveTasks()?.find((x) => x.id === seriesId)
  const today = useToday()
  const [value, setValue] = useState<string | null>(null)
  const fields = useHabitReadingFields(add ? seriesId : null)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [submission] = useState(uuid)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!series || (add && !fields)) return null
  const shown = value ?? (add ? String(habitStep(series)) : '')
  const n = Number(shown)
  const valid = shown !== '' && Number.isFinite(n) && (add ? n > 0 : n >= 0)
  const text = (id: string, preset: number | null) => draft[id] ?? String(preset ?? '')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid || busy || (add && !fields)) return
    const values: { id: string; value: number }[] = []
    if (Object.entries(draft).some(([id, value]) => value.trim() && !fields?.some((f) => f.measure.id === id))) {
      return setError(t('This measure is no longer linked to the habit.'))
    }
    for (const { measure, preset } of fields ?? []) {
      const raw = text(measure.id, preset)
      if (!raw.trim()) continue
      const reading = parseMeasure(measure, raw, currentLocale())
      if (reading === null || (measure.kind === 'counted' && reading === 0)) return setError(t('Enter a valid reading for {title}', { title: measure.title }))
      values.push({ id: measure.id, value: reading })
    }
    setBusy(true)
    try {
      const write = () => changeAmount(seriesId, add ? { add: n } : { exact: n }, { date, readings: { submission, values } })
      // Only today's amount decides where the habit is listed.
      const tied = await checkInWithActivities(seriesId, date)
      const r = date === logicalToday() ? await settledHere(seriesId, write) : await write()
      if (r?.entry) await amountChangeToast(r.label, r.entry.id, tied)
      onClose()
    } catch (err) {
      setError(actionErrorMessage(err))
      setBusy(false)
    }
  }
  return (
    <Dialog title={`${series.title || t('Untitled')} · ${formatDate(date, 'full', undefined, today)}`} onClose={() => { if (!busy) onClose() }} testId="habit-amount">
      <form className="space-y-4" onSubmit={submit}>
        <Field label={series.habit_unit ? t('Amount ({unit})', { unit: series.habit_unit }) : t('Amount')}>
          <Input autoFocus onFocus={(e) => e.currentTarget.select()} type="number" inputMode="decimal" min={0} value={shown} onChange={(e) => setValue(e.target.value)} placeholder={String(series.habit_amount ?? '')} data-habit-set-amount />
        </Field>
        {fields?.map(({ measure, preset }) => <Field key={measure.id} label={measure.title}>
          <Input aria-label={measure.title} placeholder={measure.unit} value={text(measure.id, preset)} onChange={(e) => { setDraft({ ...draft, [measure.id]: e.target.value }); setError('') }} />
        </Field>)}
        {error && <ErrorText>{error}</ErrorText>}
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!valid || busy || (add && !fields)} data-habit-amount-save>{add ? t('Add') : t('Save')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
