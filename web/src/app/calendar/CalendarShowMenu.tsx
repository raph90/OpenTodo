// The Show menu beside Calendars (fork: calendar-show-filter): what the Day, Week and Days
// grids draw, per device. A button from 768 px; on a phone its items join the page's menu.
import { act } from '../actionError'
import { setShowEvents } from '../../lib/calendarFeeds'
import { calendarHidden, setShown, type ShowKind } from '../../lib/calendarShow'
import { t } from '../../lib/i18n'
import { DESKTOP_HEADER_QUERY, Icon, Menu, MenuItem, MenuSeparator, useMediaQuery } from '../../ui'

const LABELS: { kind: ShowKind | 'events'; label: () => string }[] = [
  { kind: 'tasks', label: () => t('Tasks') },
  { kind: 'repeating', label: () => t('Repeating items') },
  { kind: 'habits', label: () => t('Habits') },
  { kind: 'events', label: () => t('Calendar events') },
  { kind: 'slots', label: () => t('Slots') },
  { kind: 'frames', label: () => t('Frames') },
]

export function CalendarShowMenu({ eventsShown, calendars, menu = false }: { eventsShown: boolean; calendars: boolean; menu?: boolean }) {
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const hidden = calendarHidden.use()
  if (desktop === menu) return null
  // Calendar events only once a calendar is connected (the Calendars menu shows then too).
  const items = LABELS.filter((x) => calendars || x.kind !== 'events').map(({ kind, label }) => {
    const on = kind === 'events' ? eventsShown : !hidden.has(kind)
    return <MenuItem key={kind} label={label()} checked={on} keepOpen data-calendar-show={kind}
      onSelect={() => (kind === 'events' ? act(setShowEvents(!on)) : setShown(hidden, kind, !on))} />
  })
  if (menu) return <>{items}<MenuSeparator /></>
  const filtered = hidden.size > 0 || (calendars && !eventsShown)
  return (
    <Menu kind="menu" label={t('Show')} namedByContent triggerProps={{ 'data-calendar-show-menu': true }}
      triggerClassName={`ui-btn ui-btn--ghost ui-btn--sm ${filtered ? 'bg-sunken dark:bg-raised' : 'text-muted'}`}
      trigger={<><Icon name="eye" size="sm" />{t('Show')}</>}>
      {items}
    </Menu>
  )
}
