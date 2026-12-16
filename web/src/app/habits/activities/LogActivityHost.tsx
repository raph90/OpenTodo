// "Log activity…" from the command menu (OpenSpec change activities, D2, D6): a
// name, then an optional amount and unit ("choc 45g"). An exact name wins, then
// one prefix or word match; an ambiguous name is named back, never guessed.
import { useState, type FormEvent } from 'react'
import { matchActivity, parseActivityInput } from '../../../lib/activities'
import { logActivity } from '../../../lib/activityActions'
import { t } from '../../../lib/i18n'
import { useLiveTasks } from '../../../lib/liveTasks'
import { Button, Dialog, DialogFooter, ErrorText, Input } from '../../../ui'
import { act } from '../../actionError'
import { showUndoToast } from '../../bulk/toastStore'
import { useToday } from '../../useViews'
import { closeLogActivity } from './logActivityStore'

export default function LogActivityHost() {
  const live = useLiveTasks()
  const tasks = live ?? []
  const today = useToday()
  const [text, setText] = useState('')
  const [error, setError] = useState<string>()
  function submit(e: FormEvent) {
    e.preventDefault()
    const { name, amount } = parseActivityInput(text)
    if (amount !== null && amount <= 0) return setError(t('Enter an amount greater than zero'))
    const found = matchActivity(name, tasks)
    if ('error' in found) {
      return setError(found.error === 'ambiguous'
        ? t('More than one activity matches: {names}', { names: found.names.join(', ') })
        : t('No activity is called {name}', { name }))
    }
    act(logActivity(found.activity.id, amount === null ? undefined : { add: amount }, { today }).then((r) => {
      if (r) showUndoToast(r.label, r.entry.id)
      closeLogActivity()
    }))
  }
  return (
    <Dialog title={t('Log activity')} onClose={closeLogActivity} testId="log-activity">
      <form className="space-y-3" onSubmit={submit} data-log-activity-form data-log-activity-ready={live ? '' : undefined}>
        <Input autoFocus aria-label={t('Activity and amount')} value={text} onChange={(e) => { setText(e.target.value); setError(undefined) }}
          placeholder={t('choc 45g')} aria-invalid={!!error || undefined} data-log-activity-input />
        {error && <ErrorText data-log-activity-error>{error}</ErrorText>}
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={closeLogActivity}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!text.trim() || !live}>{t('Log')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
