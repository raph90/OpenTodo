// "Dates…" in a project's menu (project-dates): its optional start date and deadline, and
// (project-sectors) the week, month or quarter it is planned for. The rule (a sub-project's
// dates sit inside its parent's) refuses here, saying why.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { logicalToday } from '../lib/dates'
import { t } from '../lib/i18n'
import { datesOf, setProjectDates } from '../lib/projectDates'
import { laterPeriods, sectorChoices, sectorLabel } from '../lib/sectorNames'
import { useTimeSectors } from '../lib/sectorPrefs'
import type { Project } from '../lib/types'
import { showUndoToast } from './bulk/toastStore'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { Button, Dialog, DialogFooter, Field, Input, Select } from '../ui'

export function ProjectDatesDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  // What the dialog opened with: only a date the person changed is saved (PR 159 review).
  const [opened] = useState(() => datesOf(project))
  const [dates, setDates] = useState(opened)
  const [error, setError] = useState<string>()
  const sectorsOn = useTimeSectors()
  // A save may wait on the server's check: once this dialog is gone (Cancel, then Dates… again), its
  // answer must not close the dialog that replaced it (PR 166 review). The saved dates keep their Undo.
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  async function submit(e: FormEvent) {
    e.preventDefault()
    try {
      const edit = { ...(dates.start !== opened.start ? { start: dates.start } : {}), ...(dates.deadline !== opened.deadline ? { deadline: dates.deadline } : {}), ...(dates.sector !== opened.sector ? { sector: dates.sector } : {}) }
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
        {/* project-sectors: offered while Time sectors is on, or while the project has one, so it can be cleared. */}
        {(sectorsOn || !!opened.sector) && <PlannedFor value={dates.sector ?? ''} onChange={(sector) => { setDates({ ...dates, sector }); setError(undefined) }} />}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" data-project-dates-save>{t('Save')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}

/** The period a project is planned for: none, the six relative choices, then later weeks, months and quarters. */
function PlannedFor({ value, onChange }: { value: string; onChange: (sector: string) => void }) {
  const dt = useDateTimeFormat()
  const today = logicalToday()
  const near = sectorChoices(today, dt.resolved)
  const later = (['week', 'month', 'quarter'] as const).map((kind) => laterPeriods(kind, today, dt.resolved))
  const listed = value === '' || near.some((c) => c.sector === value) || later.some((l) => l.some((p) => p.sector === value))
  return (
    <Field label={t('Planned for')}>
      <Select value={value} onChange={(e) => onChange(e.target.value)} data-project-sector>
        <option value="">{t('None')}</option>
        {!listed && <option value={value}>{sectorLabel(value, today, dt.resolved)?.text ?? value}</option>}
        {near.map((c) => <option key={c.sector} value={c.sector}>{`${c.name} · ${c.detail}`}</option>)}
        {later.map((l, i) => (
          <optgroup key={i} label={[t('Later weeks'), t('Later months'), t('Later quarters')][i]}>
            {l.map((p) => <option key={p.sector} value={p.sector}>{`${p.name} · ${p.detail}`}</option>)}
          </optgroup>
        ))}
      </Select>
    </Field>
  )
}
