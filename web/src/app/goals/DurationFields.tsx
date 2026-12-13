import { t } from '../../lib/i18n'
import { Input } from '../../ui'

export function durationValue(form: FormData, name: string): number | null {
  const hours = form.get(name + '-hours')
  const minutes = form.get(name + '-minutes')
  if (!hours && !minutes) return null
  const total = Number(hours) * 60 + Number(minutes)
  return Number.isSafeInteger(total) && total >= 0 && Number(minutes) < 60 ? total : null
}

export function DurationFields({ name, label, value, disabled }: { name: string; label: string; value?: number | null; disabled?: boolean }) {
  return (
    <fieldset className="flex min-w-0 items-center gap-1" disabled={disabled}>
      <legend className="sr-only">{label}</legend>
      <Input type="number" inputMode="numeric" name={name + '-hours'} min={0} step={1} max={Math.floor(Number.MAX_SAFE_INTEGER / 60) - 1}
        defaultValue={value == null ? '' : Math.floor(value / 60)} placeholder="0" aria-label={t('Hours')} className="w-16" />
      <span className="text-meta text-muted" aria-hidden="true">{t('h')}</span>
      <Input type="number" inputMode="numeric" name={name + '-minutes'} min={0} max={59} step={1}
        defaultValue={value == null ? '' : value % 60} placeholder="0" aria-label={t('Minutes')} className="w-16" />
      <span className="text-meta text-muted" aria-hidden="true">{t('m')}</span>
    </fieldset>
  )
}
