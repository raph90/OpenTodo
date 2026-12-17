// The time grid's zoom without a gesture (fork: calendar-zoom Z7, WCAG 2.5.1): three items in the calendar's menu.
import { t } from '../../lib/i18n'
import { DEFAULT_SCALE, MAX_SCALE, MIN_SCALE, stepScale } from '../../lib/gridScale'
import { MenuItem } from '../../ui'

export function CalendarScaleItems({ scale, zoomTo }: { scale: number; zoomTo: (s: number) => void }) {
  return (
    <>
      <MenuItem label={t('Larger time slots')} icon="plus" disabled={scale >= MAX_SCALE} keepOpen data-scale-in data-grid-zoom="in" onSelect={() => zoomTo(stepScale(scale, 'in'))} />
      <MenuItem label={t('Smaller time slots')} icon="minus" disabled={scale <= MIN_SCALE} keepOpen data-scale-out data-grid-zoom="out" onSelect={() => zoomTo(stepScale(scale, 'out'))} />
      {/* ×1.25 then ÷1.25 drifts in floating point, so compare with a tolerance. */}
      {Math.abs(scale - DEFAULT_SCALE) > 1e-6 && <MenuItem label={t('Default size')} icon="rotate-ccw" data-scale-reset onSelect={() => zoomTo(DEFAULT_SCALE)} />}
    </>
  )
}
