// A calendar slot as one row in Today and Upcoming (fork: today-slot-rows D3, D4): its fold
// chevron, the stack icon in the slot's colour, its name, its time range and its progress; the
// slot's tasks are the task rows drawn under it. A click opens the slot's popover. Folding is
// per device, in the list's collapse set; the slot row is never a task row, so selection,
// drags and counts never meet it.
import { Suspense, use, useRef, useState } from 'react'
import { formatTime as formatWallTime } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { slotCount, slotName, type SlotView } from '../../lib/slots'
import { GroupBarContext, hueFor, Icon, Popover } from '../../ui'
import { groupKey, setGroupCollapsed, useCollapsedGroups } from '../collapsedGroups'
import { lazy } from '../../lib/lazy'
import { openTaskPanel } from '../panel'

// The popover's contents load when it opens, so the day's entry rows stay a small chunk.
const SlotDetails = lazy(() => import('../calendar/SlotDetails').then((m) => ({ default: m.SlotDetails })))

export function SlotEntryRow({ entryKey, view, time, end, listView, separator }: { entryKey: string; view: SlotView; time: string; end: string; listView: string; separator: boolean }) {
  const folded = useCollapsedGroups().has(groupKey(listView, entryKey))
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const name = slotName(view.slot)
  const range = `${formatWallTime(time)}–${formatWallTime(end)}`
  const count = slotCount(view)
  const fold = (
    <span aria-hidden className={`inline-flex transition-transform ${folded ? '' : 'rotate-90'}`}><Icon name="chevron-right" size="xs" /></span>
  )
  const foldProps = {
    type: 'button' as const, 'data-slot-fold': '', 'aria-expanded': !folded,
    'aria-label': folded ? t('Expand {name}', { name }) : t('Collapse {name}', { name }),
    onClick: () => setGroupCollapsed(listView, entryKey, !folded),
  }
  const popover = (
    <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label={name} align="start" width="sm:w-80" className="p-3">
      {open && <Suspense fallback={null}><SlotDetails view={view} onOpenTask={(id) => { setOpen(false); openTaskPanel(id) }} onDone={() => setOpen(false)} /></Suspense>}
    </Popover>
  )
  const drop = `slot:${view.slot.id}`
  // The phone screens draw their rows as PhoneRow (no GroupBarContext bar): the slot row is one too (as habit-phone-row).
  if (!use(GroupBarContext)) {
    return (
      <li data-day-entry="slot" data-entry-key={entryKey} data-hue={hueFor(view.slot.color)} data-phone-row={entryKey} data-drop-target={drop}
        className="relative flex min-w-0 items-start bg-surface data-drop-active:ring-2 data-drop-active:ring-accent data-drop-active:ring-inset">
        <button {...foldProps}
          className="press-selected flex h-(--phone-row) w-12 shrink-0 items-center justify-center text-muted focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-focus">
          {fold}
        </button>
        <button ref={anchor} type="button" onClick={() => setOpen(true)} data-entry-open aria-haspopup="dialog" aria-expanded={open}
          className="press-selected flex min-h-(--phone-row)! min-w-0 flex-1 flex-col justify-center py-2 pe-4 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus">
          <span data-row-title className="flex min-w-0 items-center gap-1.5 text-prose text-strong">
            <Icon name="layers" size="sm" className="shrink-0 text-hue" /><span className="truncate">{name}</span>
          </span>
          <span className="mt-0.5 flex min-w-0 items-center gap-x-2 text-meta text-muted" data-phone-facts>
            <span data-fact="time" className="shrink-0 tabular-nums">{range}</span>
            <span data-fact="count" className={`min-w-0 truncate ${view.overfull ? 'text-warning' : ''}`}>{count}</span>
          </span>
        </button>
        {popover}
      </li>
    )
  }
  return (
    // A task row's anatomy (TaskRow), as the habit row: the divider on the lead slot, a 20 px
    // control where the circle stands, the time column, then the name.
    <li data-day-entry="slot" data-entry-key={entryKey} data-hue={hueFor(view.slot.color)} data-drop-target={drop}
      data-task-group-separator={separator ? '' : undefined}
      className="group row-pad relative flex items-start gap-2 rounded-control px-2 @container/row data-drop-active:ring-2 data-drop-active:ring-accent">
      <span className="row-lead mt-0.5 flex h-5" data-leading-slot aria-hidden />
      <button {...foldProps}
        className="touch-target mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-control text-muted hover:text-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        {fold}
      </button>
      <span data-row-time className="mt-px flex h-5 w-(--row-time-w) shrink-0 items-center text-meta text-muted tabular-nums">{formatWallTime(time)}</span>
      <button ref={anchor} type="button" onClick={() => setOpen(true)} data-entry-open aria-haspopup="dialog" aria-expanded={open}
        className="flex min-w-0 flex-1 items-baseline gap-2 rounded-control text-start focus-visible:outline-2 focus-visible:outline-focus">
        <span className="flex min-w-0 items-center gap-1.5 self-center text-body font-medium text-default">
          <Icon name="layers" size="xs" className="shrink-0 text-hue" /><span className="truncate">{name}</span>
        </span>
        <span className="shrink-0 text-meta text-muted tabular-nums" data-slot-range>{range}</span>
        <span data-slot-count className={`min-w-0 truncate text-meta ${view.overfull ? 'text-warning' : 'text-muted'}`}>{count}</span>
      </button>
      {popover}
    </li>
  )
}
