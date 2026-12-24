// A past day's menu (OpenSpec change habits-home, design D6): Done, Tiny, Skipped, Failed (habit-failed)
// and Clear on a scheduled day before the current occurrence, in the thread and the
// month grid. The current state is marked; Clear is offered only when a record exists.
// Note (habit-notes) opens the day's note.
import type { ReactNode } from 'react'
import type { DayCell } from '../../lib/habits'
import type { DayChoice } from '../../lib/habitActions'
import { t } from '../../lib/i18n'
import { ActionMenu, type ActionItem } from '../../ui'

/** The menu's items, also the Habits board's right-click menu on an earlier day (fork: habit-board-menu). */
export function dayMenuItems(cell: Pick<DayCell, 'state'>, onPick: (choice: DayChoice) => void, onNote?: () => void, noteLabel = t('Note…')): ActionItem[] {
  const item = (id: Exclude<DayChoice, 'clear'>, text: string, state: string): ActionItem =>
    ({ kind: 'check', id, label: text, checked: cell.state === state, onSelect: () => onPick(id) })
  return [
    item('done', t('Done'), 'done'),
    item('tiny', t('Tiny version'), 'tiny'),
    item('skipped', t('Skipped'), 'skipped'),
    item('failed', t('Failed'), 'failed'),
    ...(cell.state !== 'missed' ? [{ kind: 'action' as const, id: 'clear', label: t('Clear'), icon: 'x' as const, onSelect: () => onPick('clear') }] : []),
    ...(onNote ? [{ kind: 'action' as const, id: 'note', label: noteLabel, icon: 'pencil' as const, onSelect: onNote }] : []),
  ]
}

export function DayMenu({ cell, label, onPick, onNote, noteLabel, trigger, triggerClassName }: {
  cell: Pick<DayCell, 'date' | 'state' | 'clearOnly'>
  label: string
  onPick: (choice: DayChoice) => void
  /** Note (habit-notes D2): add or change the day's note; a day without a record asks for its state first. */
  onNote?: () => void
  /** "Value and note…" for a measured habit (habit-measure D3). */
  noteLabel?: string
  trigger?: ReactNode
  triggerClassName?: string
}) {
  const items: ActionItem[] = cell.clearOnly
    ? [{ kind: 'action', id: 'clear', label: t('Clear', { context: 'value' }), icon: 'x', onSelect: () => onPick('clear') }]
    : dayMenuItems(cell, onPick, onNote, noteLabel)
  return (
    <ActionMenu label={label} title={label} groups={[{ items }]} align="start" width="sm:w-48"
      trigger={trigger ?? <span className="sr-only">{label}</span>} triggerClassName={triggerClassName} triggerProps={{ 'data-day': cell.date, 'data-state': cell.state }} />
  )
}
