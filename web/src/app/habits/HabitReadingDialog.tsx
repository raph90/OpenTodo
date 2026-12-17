import { useState, type FormEvent } from 'react'
import { currentLocale, t } from '../../lib/i18n'
import { parseMeasure } from '../../lib/measures'
import { saveHabitReadings } from '../../lib/habitReadingActions'
import { Button, Dialog, ErrorText, Field, Input } from '../../ui'
import { actionErrorMessage } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { habitReadingRequest, type ReadingRequest } from '../../lib/habitReadingStore'

export default function HabitReadingDialog({ request }: { request: ReadingRequest }) {
  const [text, setText] = useState<Record<string, string>>(() => Object.fromEntries(request.fields.map(({ measure, preset }) => [measure.id, String(preset ?? '')])))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const close = () => habitReadingRequest.finish(request.submission)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const values = []
    for (const { measure } of request.fields) {
      if (!text[measure.id].trim()) continue
      const value = parseMeasure(measure, text[measure.id], currentLocale())
      if (value === null || (measure.kind === 'counted' && value === 0)) return setError(t('Enter a valid reading for {title}', { title: measure.title }))
      values.push({ id: measure.id, value })
    }
    setBusy(true)
    try {
      const r = await saveHabitReadings(request.seriesId, request.submission, request.date, values, request.now)
      if (r) showUndoToast(r.label, r.entry.id)
      close()
    } catch (err) {
      setError(actionErrorMessage(err))
      setBusy(false)
    }
  }
  return <Dialog title={t('Record measures')} placement="sheet" onClose={() => { if (!busy) close() }}>
    <form className="space-y-3" onSubmit={submit}>
      {request.fields.map(({ measure }) => <Field key={measure.id} label={measure.title}>
        <Input aria-label={measure.title} placeholder={measure.unit} value={text[measure.id]} onChange={(e) => { setText({ ...text, [measure.id]: e.target.value }); setError('') }} />
      </Field>)}
      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" disabled={busy} onClick={close}>{t('Skip')}</Button>
        <Button type="submit" variant="primary" disabled={busy}>{t('Save')}</Button>
      </div>
    </form>
  </Dialog>
}
