// Create / edit a stat (OpenSpec change stats, D4): its name and appearance, where
// it rests, how long effort lasts, and the four band boundaries.
import { useState, type FormEvent } from 'react'
import { bandsInOrder, createStat, updateStat } from '../../lib/statActions'
import { t } from '../../lib/i18n'
import type { Stat } from '../../lib/types'
import { Button, Dialog, DialogFooter, ErrorText, Field, Input, SegmentedControl } from '../../ui'
import { act } from '../actionError'
import { navigate } from '../router'
import { SidebarAppearance } from '../sidebarAppearanceLazy'

const LASTS = ['days', 'weeks', 'months'] as const
const BAND_NAMES = () => [t('Bad'), t('OK'), t('Good'), t('Excellent')]

/** A whole number from 0 to 100, or null. */
function readLevel(text: string): number | null {
  const s = text.trim()
  if (!/^\d{1,3}$/.test(s)) return null
  const n = Number(s)
  return n <= 100 ? n : null
}

export function StatForm({ stat, onClose }: { stat?: Stat | null; onClose: () => void }) {
  const [title, setTitle] = useState(stat?.title ?? '')
  const [icon, setIcon] = useState<string | null>(stat?.icon ?? null)
  const [color, setColor] = useState<string | undefined>(stat?.color ?? undefined)
  const [baseline, setBaseline] = useState(String(stat?.baseline ?? 50))
  const [lasts, setLasts] = useState<string>(stat?.lasts || 'weeks')
  const [bands, setBands] = useState(() => [stat?.band_bad ?? 20, stat?.band_ok ?? 40, stat?.band_good ?? 60, stat?.band_excellent ?? 80].map(String))
  const [error, setError] = useState<string>()

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const base = readLevel(baseline)
    const b = bands.map(readLevel)
    if (base === null) return setError(t('Enter a number from 0 to 100'))
    if (b.some((x) => x === null) || !bandsInOrder(b as number[])) return setError(t('Bands must rise from 0 to 100'))
    const [bandBad, bandOk, bandGood, bandExcellent] = b as number[]
    const input = { title, icon, color: color ?? null, baseline: base, lasts, band_bad: bandBad, band_ok: bandOk, band_good: bandGood, band_excellent: bandExcellent }
    act((async () => {
      // An edit writes only the fields that changed, so another device's edit of another field survives.
      if (!stat) {
        navigate({ view: 'goals', tab: 'stats', stat: await createStat(input) })
      } else {
        const was = stat as unknown as Record<string, unknown>
        const changed = Object.fromEntries(Object.entries(input).filter(([k, v]) => (k === 'title' ? (v as string).trim() !== stat.title : v !== (was[k] ?? null))))
        if (Object.keys(changed).length) await updateStat(stat.id, changed)
      }
      onClose()
    })())
  }

  const names = BAND_NAMES()
  return (
    <Dialog title={stat ? t('Edit stat') : t('New stat')} onClose={onClose} placement="sheet" testId="stat-form">
      <form className="space-y-4" onSubmit={submit} data-stat-form>
        <Field label={t('Name')}>
          <div className="flex items-center gap-2">
            <SidebarAppearance color={color} onColor={setColor} icon={icon} onIcon={setIcon} />
            <Input autoFocus value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} placeholder={t('Nutrition')} className="min-w-0 flex-1" data-stat-title />
          </div>
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[6rem_1fr]">
          <Field label={t('Rests at')}>
            <Input inputMode="numeric" value={baseline} onChange={(e) => { setBaseline(e.target.value); setError(undefined) }} data-stat-baseline />
          </Field>
          <Field label={t('Effort lasts')}>
            <SegmentedControl label={t('Effort lasts')} value={lasts} onChange={setLasts}
              options={LASTS.map((id) => ({ id, label: id === 'days' ? t('Days') : id === 'weeks' ? t('Weeks') : t('Months') }))} />
          </Field>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-meta font-medium text-default">{t('Bands start at')}</legend>
          <div className="grid grid-cols-4 gap-2">
            {bands.map((v, i) => (
              <label key={names[i]} className="flex flex-col gap-1 text-meta text-muted">
                {names[i]}
                <Input inputMode="numeric" value={v} aria-invalid={!!error || undefined}
                  onChange={(e) => { setBands(bands.map((x, j) => (j === i ? e.target.value : x))); setError(undefined) }} data-stat-band={i} />
              </label>
            ))}
          </div>
        </fieldset>
        {error && <ErrorText data-stat-error>{error}</ErrorText>}
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!title.trim()} data-stat-save>{stat ? t('Save') : t('Create stat')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
