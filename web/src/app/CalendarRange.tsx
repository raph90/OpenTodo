// The Day | Week | Month | Quarter | Plan switch of the Calendar destination (OpenSpec changes
// ux-overhaul, month-and-timeline-views, planner-view, quarter-view-and-plan-spans; Year left in fewer-destinations D6):
// one control in each calendar view's page header. Switching keeps the anchor date, so Week of 18 November → Month
// opens November and Day from there opens the 18th. At every width it is one button with the
// view's name ("5 days" in Days) that opens the views as a menu; choosing Days there shows a
// field for how many days (fork: calendar-range-menu).
import { useCalendarGo } from './calendar/scope'
import { t, msg, translatedList } from '../lib/i18n'
import { useState } from 'react'
import { composing } from '../lib/composeKey'
import { resettable } from '../lib/moduleState'
import { DAYS_SHOWN, daysShown } from '../lib/calendarMode'
import { MenuTailContext } from '../ui/Menu'
import { DESKTOP_HEADER_QUERY, Icon, Input, Menu, MenuItem, useMediaQuery } from '../ui'

export type CalendarRangeMode = 'day' | 'week' | 'days' | 'month' | 'quarter' | 'plan'

const MODES: { mode: CalendarRangeMode; label: string }[] = translatedList([
  { mode: 'day', label: msg('Day') },
  { mode: 'week', label: msg('Week') },
  { mode: 'days', label: msg('Days') },
  { mode: 'month', label: msg('Month') },
  { mode: 'quarter', label: msg('Quarter') },
  { mode: 'plan', label: msg('Plan') },
], 'label')

// Days chosen from a view that is not a time grid: the Days view mounts anew, and opens its menu on the count.
let countRequested = false
resettable('calendarRange', () => { countRequested = false })

/** The views drawn by the same time grid as Days: switching among them keeps the menu open. */
const GRID = new Set<CalendarRangeMode>(['day', 'week', 'days'])

export function CalendarRangeSwitch({ mode, date }: { mode: CalendarRangeMode; date?: string }) {
  const [open, setOpen] = useState(() => { const r = countRequested && mode === 'days'; if (r) countRequested = false; return r })
  // Inside a project's Calendar layout the switch stays in the project page (calendar-clarity D5).
  const go = useCalendarGo()
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const count = daysShown.use()
  const name = mode === 'days' ? t('{n} days', { n: count }) : MODES.find((m) => m.mode === mode)?.label
  // Its own menu: the page header's tail (Help, the overflow) stays with the page's More menu.
  return (
    <MenuTailContext.Provider value={null}>
    <Menu kind="menu" label={t('Calendar range')} namedByContent align="end" open={open} onOpenChange={setOpen}
      triggerClassName={`ui-btn ui-btn--ghost ui-btn--sm${desktop ? '' : ' ms-auto'}`} triggerProps={{ 'data-calendar-range': mode }}
      trigger={<><span className="sr-only">{t('Calendar range')} </span>{name}<Icon name="chevron-down" size="sm" /></>}>
      {(close) => <>
        {MODES.map((m) => (
          <div key={m.mode}>
            <MenuItem label={m.label} checked={mode === m.mode} radio keepOpen={m.mode === 'days'} data-calendar-range-item={m.mode}
              onSelect={() => { if (m.mode === mode) return; if (m.mode === 'days' && !GRID.has(mode)) countRequested = true; go(m.mode, date) }} />
            {m.mode === 'days' && mode === 'days' && <DaysCount count={count} onDone={close} />}
          </div>
        ))}
      </>}
    </Menu>
    </MenuTailContext.Provider>
  )
}

/** Days's count, typed (fork: calendar-n-days): a whole number from 2 to 7, applied as it is typed; Enter closes the menu. */
function DaysCount({ count, onDone }: { count: number; onDone: () => void }) {
  const [text, setText] = useState(String(count))
  const [min, max] = [DAYS_SHOWN[0], DAYS_SHOWN[DAYS_SHOWN.length - 1]]
  const valid = (v: string) => /^\d+$/.test(v.trim()) && DAYS_SHOWN.includes(Number(v))
  return (
    <div className="flex items-center gap-2 ps-8 pe-2 pb-1.5">
      <Input value={text} inputMode="numeric" aria-label={t('Number of days')} aria-invalid={!valid(text)} className="w-14 text-center tabular-nums" data-days-count
        autoFocus onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => { setText(e.target.value); if (valid(e.target.value)) daysShown.set(Number(e.target.value)) }}
        onBlur={() => { if (!valid(text)) setText(String(count)) }}
        // The menu's arrow-key roving and typeahead stay out of the field; Escape still closes.
        onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Escape') return; e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); onDone() } }} />
      <span className="text-meta text-muted">{t('{min}–{max}', { min, max })}</span>
    </div>
  )
}
