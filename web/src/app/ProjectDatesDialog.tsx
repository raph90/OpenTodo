// "Dates…" in a project's menu (project-dates): its optional start date and deadline.
// The rule (a sub-project's dates sit inside its parent's) refuses here, saying why.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { t } from '../lib/i18n'
import { datesOf, setProjectDates } from '../lib/projectDates'
import type { Project } from '../lib/types'
import { showUndoToast } from './bulk/toastStore'
import { Button, Dialog, DialogFooter, Field, Input } from '../ui'

export function ProjectDatesDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  // What the dialog opened with: only a date the person changed is saved (PR 159 review).
  const [opened] = useState(() => datesOf(project))
  const [dates, setDates] = useState(opened)
  const [error, setError] = useState<string>()
  // A save may wait on the server's check: once this dialog is gone (Cancel, then Dates… again), its
  // answer must not close the dialog that replaced it (PR 166 review). The saved dates keep their Undo.
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  async function submit(e: FormEvent) {
    e.preventDefault()
    try {
      const edit = { ...(dates.start !== opened.start ? { start: dates.start } : {}), ...(dates.deadline !== opened.deadline ? { deadline: dates.deadline } : {}) }
      const r = await setProjectDates(project.id, edit)
      if (alive.current) onClose()
      if (r.entry) showUndoToast(r.label, r.entry.id)
    } catch (err) {
      if (alive.current) setError(err instanceof Error ? err.message : String(err))
    }
  }
  return (
    <Dialog title={t('Dates of {name}', { name: project.name })} onClose={onClose} testId="project-dates">
      <form className="space-y-4" onSubmit={(e) => void submit(e)} data-project-dates-form>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Start date')}>
            <Input type="date" value={dates.start} onChange={(e) => { setDates({ ...dates, start: e.target.value }); setError(undefined) }} data-project-start />
          </Field>
          <Field label={t('Deadline')} error={error}>
            <Input type="date" value={dates.deadline} onChange={(e) => { setDates({ ...dates, deadline: e.target.value }); setError(undefined) }} data-project-deadline />
          </Field>
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" data-project-dates-save>{t('Save')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
