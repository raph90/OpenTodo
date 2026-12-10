// The menu of a habit's own block on the calendar (fork: habit-calendar-menu): what
// its check button offers (Check in, the tiny version, Skip this day; an amount
// habit's Add, Subtract and Set amount), then Open and Move to… for the current
// occurrence alone. Loaded on first use, so the calendar's first load carries none of it.
import { useRef, useState } from 'react'
import { t } from '../../lib/i18n'
import { useMembershipMap, useSeriesRecords } from '../../lib/localData'
import { canEditTasks, roleOf } from '../../lib/sharing'
import type { Task } from '../../lib/types'
import { Menu, MenuGroup, MenuItem } from '../../ui'
import { checkInItems, checkStateOf } from '../habits/HabitRow'
import { useHabitOptions } from '../habits/useHabitOptions'
import { setPanelTaskId } from '../panel'
import { useToday } from '../useViews'
import { MoveOccurrenceDialog } from './occurrenceMenu'

export default function HabitBlockMenu({ task, x, y, onClose }: { task: Task; x: number; y: number; onClose: () => void }) {
  const rows = useSeriesRecords(task.id)
  const opts = useHabitOptions()
  const today = useToday()
  const memberships = useMembershipMap()
  const [moving, setMoving] = useState(false)
  // Move to… closes the menu as it opens the dialog: the close must not end both.
  const movingRef = useRef(false)
  const canAct = canEditTasks(roleOf(task.project_id, memberships))
  const checks = canAct ? checkInItems(task, checkStateOf(task, rows, today, opts), today) : []
  const due = task.due
  if (moving && due) {
    return <MoveOccurrenceDialog p={{ seriesId: task.id, occurrence: due.date, date: due.date, time: due.time }} onClose={onClose} />
  }
  return (
    // The hidden trigger sits at the pointer, so the panel opens there (as a projection's menu does).
    <Menu kind="menu" label={t('Habit actions')} trigger={<span className="sr-only" />} triggerClassName="sr-only"
      triggerProps={{ style: { /* physical: at the pointer */ position: 'fixed', left: x, top: y } }} align="start" width="sm:w-64" open
      onOpenChange={(open) => { if (!open && !movingRef.current) onClose() }}>
      <MenuGroup>
        {checks.map((c) => c.kind === 'action' && (
          <MenuItem key={c.id} label={c.label} icon={c.icon} data-occurrence-action={c.id} onSelect={c.onSelect} />
        ))}
        <MenuItem label={t('Open')} icon="panel-right" data-occurrence-action="open" onSelect={() => setPanelTaskId(task.id)} />
        {canAct && due && <MenuItem label={t('Move to…')} icon="calendar-days" data-occurrence-action="move" onSelect={() => { movingRef.current = true; setMoving(true) }} />}
      </MenuGroup>
    </Menu>
  )
}
