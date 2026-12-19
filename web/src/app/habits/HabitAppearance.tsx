import { useId } from 'react'
import { hueName } from '../../lib/colourNames'
import { t } from '../../lib/i18n'
import { HUES, hueFor, IconPicker, Menu } from '../../ui'
import { HabitTile } from './HabitTile'

export function HabitAppearance({ title, icon, color, onIcon, onColor }: {
  title: string
  icon: string
  color: string
  onIcon: (name: string) => void
  onColor: (hex: string) => void
}) {
  const label = useId()
  const current = color ? hueFor(color) : null
  const ring = 'ring-2 ring-accent ring-offset-2 ring-offset-surface'
  const swatch = 'touch-target inline-flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus'
  return (
    <>
      <div className="space-y-1.5">
        <p className="text-body font-medium text-default" id={label}>{t('Colour')}</p>
        <div role="radiogroup" aria-labelledby={label} className="flex flex-wrap gap-1" data-habit-colours>
          <button type="button" role="radio" aria-checked={current === null} aria-label={t('Automatic')} data-habit-colour=""
            className={swatch} onClick={() => onColor('')}>
            <span className={`block h-5 w-5 rounded-full border border-dashed border-strong ${current === null ? ring : ''}`} />
          </button>
          {HUES.map((h) => (
            <button key={h.name} type="button" role="radio" aria-checked={h.name === current} aria-label={hueName(h.name)} data-habit-colour={h.hex}
              className={swatch} onClick={() => onColor(h.hex)}>
              <span data-hue={h.name} className={`block h-5 w-5 rounded-full bg-hue-solid ${h.name === current ? ring : ''}`} />
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3" data-hue={hueFor(color || null)}>
        <p className="text-body font-medium text-default">{t('Icon')}</p>
        <Menu kind="dialog" label={t('Choose icon')} align="end" className="p-1 in-data-[overlay=sheet]:px-2" triggerClassName="ui-btn ui-btn--secondary ui-btn--md" triggerProps={{ 'data-habit-icon': icon } as Record<string, string>}
          trigger={<><HabitTile series={{ title, habit_icon: icon }} size="sm" />{icon ? t('Change') : t('Automatic')}</>}>
          {(close) => <IconPicker value={icon || null} onClose={close} onPick={(name) => { onIcon(name ?? ''); close() }} />}
        </Menu>
      </div>
    </>
  )
}
