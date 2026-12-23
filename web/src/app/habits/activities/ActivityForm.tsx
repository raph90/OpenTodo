import { useState, type FormEvent } from 'react'
import { createActivity, updateActivity } from '../../../lib/activityActions'
import { setTrackerSection } from '../../../lib/trackerSections'
import { TrackerSectionField } from '../../TrackerSections'
import { t } from '../../../lib/i18n'
import type { Task } from '../../../lib/types'
import { Button, Dialog, DialogFooter, ErrorText, Field, Input } from '../../../ui'
import { act } from '../../actionError'
import { navigate } from '../../router'
import { useCategoryField } from '../../useCategoryField'
import { HabitAppearance } from '../HabitAppearance'

/** A typed amount: a dot or a comma for decimals; null when it is not a number. */
export function readAmount(text: string): number | null {
  const s = text.trim().replace(',', '.')
  if (!/^\d+(?:\.\d+)?$|^\.\d+$/.test(s)) return null
  return Number(s)
}

export function ActivityForm({ activity, onClose, opensPage = true }: { activity?: Task | null; onClose: () => void; opensPage?: boolean }) {
  const [title, setTitle] = useState(activity?.title ?? '')
  const [initial] = useState({ icon: activity?.habit_icon ?? '', color: activity?.habit_color ?? '' })
  const [icon, setIcon] = useState(initial.icon)
  const [color, setColor] = useState(initial.color)
  const [unit, setUnit] = useState(activity?.habit_unit ?? '')
  const [serving, setServing] = useState(String(activity?.habit_step && activity.habit_step > 0 ? activity.habit_step : 1))
  const [error, setError] = useState<string>()
  const categories = useCategoryField(activity?.labels)
  // The section when the form opened: a save writes it only if the person changed it here,
  // so a move synced from another device while the form is open is not undone (PR 165 review).
  const [opened] = useState<string | null>(activity?.tracker_section_id ?? null)
  const [section, setSection] = useState<string | null>(opened)
  function submit(e: FormEvent) {
    e.preventDefault()
    const n = readAmount(serving)
    if (!title.trim() || categories.busy) return
    if (n === null || n <= 0) return setError(t('Enter an amount greater than zero'))
    act((async () => {
      // Compare with the original draft, not a newer value received during sync.
      const input = {
        title, unit, serving: n, ...categories.patch,
        icon: icon === initial.icon ? undefined : icon,
        color: color === initial.color ? undefined : color,
      }
      if (activity) {
        await updateActivity(activity.id, input)
        if (section !== opened) await setTrackerSection('activities', activity.id, section)
      } else {
        const id = await createActivity(input)
        if (section) await setTrackerSection('activities', id, section)
        if (opensPage) navigate({ view: 'habits', tab: 'activities', activity: id })
      }
      onClose()
    })())
  }
  return (
    <Dialog title={activity ? t('Edit activity') : t('New activity')} onClose={onClose} placement="sheet" testId="activity-form">
      <form className="space-y-4" onSubmit={submit} data-activity-form>
        <Field label={t('Name')}><Input autoFocus value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} placeholder={t('Takeaway')} data-activity-title /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Usual amount')}>
            <Input inputMode="decimal" value={serving} onChange={(e) => { setServing(e.target.value); setError(undefined) }} aria-invalid={!!error || undefined} data-activity-serving />
          </Field>
          <Field label={t('Unit')}><Input value={unit} maxLength={16} onChange={(e) => setUnit(e.target.value)} placeholder={t('g')} data-activity-unit /></Field>
        </div>
        {categories.field}
        <TrackerSectionField tab="activities" value={section} onChange={setSection} />
        <HabitAppearance title={title} icon={icon} color={color} onIcon={setIcon} onColor={setColor} />
        {error && <ErrorText>{error}</ErrorText>}
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!title.trim() || categories.busy} data-activity-save>{activity ? t('Save') : t('Create activity')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
