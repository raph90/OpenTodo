// The habit form's Times and Remind (OpenSpec change habit-times D5, D7): the times of the
// day, each done on its own from two, and one setting for how long before each it reminds.
import { formatTime } from '../../lib/dates'
import { MAX_HABIT_TIMES, type RemindBefore } from '../../lib/habitTimes'
import { t } from '../../lib/i18n'
import { Button, Field, IconButton, Select } from '../../ui'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { TimeField } from '../datetime/TimeField'

const BEFORE: readonly Exclude<RemindBefore, null | 0>[] = [5, 10, 15, 30]

export function HabitTimesField({ times, onTimes, before, onBefore, error, explain }: {
  times: readonly (string | null)[]
  onTimes: (next: (string | null)[]) => void
  before: RemindBefore
  onBefore: (next: RemindBefore) => void
  error?: string
  /** Shows that each time is done on its own (two or more times on a yes/no habit, D1). */
  explain: boolean
}) {
  const { resolved } = useDateTimeFormat()
  const set = (i: number, v: string | null) => onTimes(times.map((x, j) => (j === i ? v : x)))
  return (
    <>
      <Field label={t('Times')} error={error} description={explain ? t('Each time is done on its own; the day is kept when all are.') : undefined}>
        <div className="space-y-1.5" data-habit-time-list>
          {times.map((time, i) => (
            <div key={i} className="flex items-center gap-1" data-habit-time>
              <TimeField label={t('Times')} hideLabel value={time} onChange={(v) => set(i, v)} />
              <IconButton icon="x" size="sm" label={time ? t('Remove {time}', { time: formatTime(time, resolved) }) : t('Remove this time')} onClick={() => onTimes(times.filter((_, j) => j !== i))} />
            </div>
          ))}
          <Button type="button" variant="ghost" size="sm" icon="plus" disabled={times.length >= MAX_HABIT_TIMES} onClick={() => onTimes([...times, null])} data-habit-time-add>{t('Add a time')}</Button>
        </div>
      </Field>
      {times.some(Boolean) && (
        <Field label={t('Remind')}>
          <Select value={before === null ? 'off' : String(before)} onChange={(e) => onBefore(e.target.value === 'off' ? null : (Number(e.target.value) as RemindBefore))} data-habit-remind-before>
            <option value="off">{t('Off')}</option>
            <option value="0">{t('At the time')}</option>
            {BEFORE.map((n) => <option key={n} value={String(n)}>{t('{n} minutes before', { n })}</option>)}
          </Select>
        </Field>
      )}
    </>
  )
}
