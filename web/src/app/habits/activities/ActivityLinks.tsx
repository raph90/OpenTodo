import { useState } from 'react'
import { amountText } from '../../../lib/activities'
import { removeEffect } from '../../../lib/activityActions'
import { previewLink, saveLink, type LinkPreview } from '../../../lib/activityLinkActions'
import { formatInstant } from '../../../lib/dates'
import { t } from '../../../lib/i18n'
import { closesCycle, earlierTotal, linkConfig, linkReview, logId, privateActivity } from '../../../lib/linkedActivities'
import type { Effect, HabitTally, Task } from '../../../lib/types'
import { Button, Combobox, Dialog, DialogFooter, ErrorText, Field, Input, ListGroupHeader, Select } from '../../../ui'
import { act } from '../../actionError'
import { showUndoToast } from '../../bulk/toastStore'
import { readAmount } from './ActivityForm'
import type { ActivitiesModel } from './useActivitiesModel'

function entryText(row: HabitTally, unit: string) {
  return [amountText(row.count, unit), earlierTotal(row) ? t('Earlier total') : row.created_at && formatInstant(row.created_at, 'time'), row.note].filter(Boolean).join(' · ')
}

function Review({ preview, close, back }: { preview: LinkPreview; close: () => void; back: () => void }) {
  const [choices, setChoices] = useState<Record<string, string>>({})
  const [stale, setStale] = useState(false)
  const [saving, setSaving] = useState(false)
  const { from, to, rows, base, before } = preview
  const unit = to.habit_unit ?? ''
  const after = rows.reduce((sum, row) => sum + ((choices[row.id] ?? row.choice) === 'add' ? row.amount : 0), base)
  const ready = rows.every((row) => choices[row.id] ?? row.choice)
  function save() {
    setSaving(true)
    act(saveLink(preview, choices).then((r) => {
      if (!r) return setStale(true)
      showUndoToast(r.label, r.entry.id)
      close()
    }).finally(() => setSaving(false)))
  }
  return (
    <Dialog title={t('Review linked logs')} placement="sheet" onClose={close}>
      <div className="space-y-4">
        <p className="text-body font-medium">{from.title} → {to.title}</p>
        {rows.map(({ id, source, targets, amount, aggregate, choice }) => (
          <div key={id} className="space-y-1 text-meta">
            <p className="wrap-anywhere tabular-nums">{source.date} · {entryText(source, from.habit_unit ?? '')} → {amountText(amount, unit)}</p>
            {aggregate && <p className="text-muted">{t('Individual logs unavailable')}</p>}
            {(aggregate || targets.length > 0 || choice !== 'add') && (
              <Select aria-label={t('Count log on {date}', { date: source.date! })} className="w-full" value={choices[id] ?? choice}
                onChange={(e) => setChoices({ ...choices, [id]: e.target.value })}>
                <option value="" disabled>{t('Choose how to count this log…')}</option>
                {targets.map((row) => <option key={row.id} value={logId(row)}>{t('Match {entry}', { entry: entryText(row, unit) })}</option>)}
                <option value="add">{t('Add separately')}</option>
                <option value="skip">{t('Skip')}</option>
              </Select>
            )}
          </div>
        ))}
        <p className="text-body font-medium tabular-nums" aria-live="polite">{to.title}: {amountText(before, unit)} → {amountText(after, unit)}</p>
        {stale && <ErrorText>{t('Logs changed. Go back and review them again.')}</ErrorText>}
        <DialogFooter>
          <Button size="sm" variant="ghost" onClick={back}>{t('Back')}</Button>
          <Button size="sm" variant="ghost" onClick={close}>{t('Cancel')}</Button>
          <Button size="sm" variant="primary" disabled={!ready || stale || saving} onClick={save}>{t('Save link')}</Button>
        </DialogFooter>
      </div>
    </Dialog>
  )
}

function LinkEditor({ activity, available, link, close }: { activity: Task; available: Task[]; link?: Effect; close: () => void }) {
  const config = link && linkConfig(link)
  const [target, setTarget] = useState(available.find((a) => a.id === link?.target_id))
  const [per, setPer] = useState(String(config?.per ?? 1))
  const [proportional, setProportional] = useState(!!config?.per)
  const [amount, setAmount] = useState(String(link?.amount ?? 1))
  const [preview, setPreview] = useState<LinkPreview>()
  const [error, setError] = useState(false)
  if (preview) return <Review preview={preview} close={close} back={() => setPreview(undefined)} />
  function review() {
    if (!target) return
    act(previewLink({ source: activity.id, target: target.id, amount: readAmount(amount) ?? 0,
      per: proportional ? readAmount(per) ?? 0 : undefined, edit: !!link }).then((result) => {
      if (!result) return setError(true)
      setError(false)
      setPreview(result)
    }))
  }
  return (
    <Dialog title={t('Link activity')} placement="sheet" onClose={close}>
      <div className="space-y-4">
        {target ? <p className="text-body font-medium">{activity.title} → {target.title}</p>
          : <Combobox label={t('Activity')} placeholder={t('Choose an activity…')} source={available}
            getKey={(a) => a.id} getLabel={(a) => a.title} onPick={setTarget} />}
        <Field label={t('How to count')}>
          <Select value={proportional ? 'per' : 'fixed'} onChange={(e) => setProportional(e.target.value === 'per')}>
            <option value="fixed">{t('Fixed amount per log')}</option>
            <option value="per">{t('Proportional to amount')}</option>
          </Select>
        </Field>
        <Field label={target?.habit_unit ? t('Amount ({unit})', { unit: target.habit_unit }) : t('Amount')}>
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        {proportional && <Field label={t('For every ({unit})', { unit: activity.habit_unit || activity.title })}>
          <Input inputMode="decimal" value={per} onChange={(e) => setPer(e.target.value)} />
        </Field>}
        {error && <ErrorText>{t('Check the quantities and choose an available activity.')}</ErrorText>}
        <DialogFooter>
          <Button size="sm" variant="ghost" onClick={close}>{t('Cancel')}</Button>
          <Button size="sm" variant="primary" onClick={review} disabled={!target}>{t('Review logs')}</Button>
        </DialogFooter>
      </div>
    </Dialog>
  )
}

export function ActivityLinks({ activity, model }: { activity: Task; model: ActivitiesModel }) {
  const [editor, setEditor] = useState<Effect | 'new'>()
  if (!privateActivity(activity)) return null
  const links = model.links ?? []
  const mine = links.filter((e) => e.source_id === activity.id)
  const available = model.activities.filter(privateActivity)
  const options = available.filter((a) => !mine.some((e) => e.target_id === a.id) && !closesCycle(activity.id, a.id, links))
  if (!mine.length && !options.length) return null
  const pending = mine.length && linkReview(model.tasks, links, model.tallies)
  return (
    <section className="mb-6 space-y-2" aria-label={t('Linked activities')}>
      <ListGroupHeader title={t('Linked activities')} />
      {mine.map((link) => {
        const target = available.find((a) => a.id === link.target_id)
        const per = linkConfig(link)?.per
        const amount = amountText(link.amount, target?.habit_unit ?? '')
        return <div key={link.id} className="flex flex-wrap items-center gap-2 text-meta">
          <span className="min-w-0 flex-1 wrap-anywhere">{target ? `${target.title} · ${per
            ? t('{amount} per {quantity}', { amount, quantity: amountText(per, activity.habit_unit ?? '') })
            : t('{amount} per log', { amount })}` : t('Unavailable')}</span>
          {target && <Button size="sm" variant="secondary" onClick={() => setEditor(link)}>{pending && pending.has(link.id) ? t('Review logs') : t('Edit')}</Button>}
          <Button size="sm" variant="ghost" onClick={() => act(removeEffect(link.id).then((r) => { if (r) showUndoToast(r.label, r.entry.id) }))}>{t('Unlink')}</Button>
        </div>
      })}
      {!!options.length && <Button size="sm" variant="secondary" onClick={() => setEditor('new')}>{t('Link activity')}</Button>}
      {editor && <LinkEditor activity={activity} available={editor === 'new' ? options : available}
        link={editor === 'new' ? undefined : editor} close={() => setEditor(undefined)} />}
    </section>
  )
}
