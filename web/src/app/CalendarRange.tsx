// The Day | Week | Month | Quarter | Plan switch of the Calendar destination (OpenSpec changes
// ux-overhaul, month-and-timeline-views, planner-view, quarter-view-and-plan-spans; Year left in fewer-destinations D6):
// one control in each calendar view's page header. Switching keeps the anchor date, so Week of 18 November → Month
// opens November and Day from there opens the 18th. At every width it is one button with the
// view's name ("5 days" in Days) that opens the views as a menu; choosing Days there shows a
// field for how many days (fork: calendar-range-menu).
import { useCalendarGo } from './calendar/scope'
import { t, msg, translatedList } from '../lib/i18n'
import { useEffect, useState } from 'react'
import { composing } from '../lib/composeKey'
import { resettable } from '../lib/moduleState'
import { DAYS_SHOWN, daysShown } from '../lib/calendarMode'
import type { ReactNode } from 'react'
import { Button, DESKTOP_HEADER_QUERY, Icon, Input, Menu, MenuItem, MenuTailContext, useMediaQuery } from '../ui'

export type CalendarRangeMode = 'day' | 'week' | 'days' | 'month' | 'quarter' | 'plan'

const MODES: { mode: CalendarRangeMode; label: string }[] = translatedList([
  { mode: 'day', label: msg('Day') },
  { mode: 'week', label: msg('Week') },
  { mode: 'days', label: msg('Days') },
  { mode: 'month', label: msg('Month') },
  { mode: 'quarter', label: msg('Quarter') },
  { mode: 'plan', label: msg('Plan') },
], 'label')

// Days chosen from another view: the menu closes with the switch and opens again on the count once
// Days shows, so it takes a fresh history entry for Back (the switch replaced the one it had).
let countRequested = false
resettable('calendarRange', () => { countRequested = false })

export function CalendarRangeSwitch({ mode, date }: { mode: CalendarRangeMode; date?: string }) {
  const [open, setOpen] = useState(false)
  // Inside a project's Calendar layout the switch stays in the project page (calendar-clarity D5).
  const go = useCalendarGo()
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const count = daysShown.use()
  // Days chosen again while shown: the count field mounts anew, so it takes focus again.
  const [asked, setAsked] = useState(0)
  // Opened once Days shows (Day and Week keep this switch mounted; Month, Quarter and Plan mount a new one),
  // a task later: the closed menu has released its Back entry by then, so this one takes a fresh entry.
  useEffect(() => {
    if (!countRequested || mode !== 'days') return
    // Consumed when it runs, so StrictMode's cleanup and second setup keep the request.
    const timer = window.setTimeout(() => { if (!countRequested) return; countRequested = false; setOpen(true) }, 0)
    return () => window.clearTimeout(timer)
  }, [mode])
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
            <MenuItem label={m.label} checked={mode === m.mode} radio keepOpen={m.mode === 'days' && mode === 'days'} data-calendar-range-item={m.mode}
              onSelect={() => {
                if (m.mode === mode) { if (mode === 'days') setAsked((n) => n + 1); return }
                if (m.mode === 'days') countRequested = true
                go(m.mode, date)
              }} />
            {m.mode === 'days' && mode === 'days' && <DaysCount key={asked} count={count} onDone={close} />}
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

/**
 * The calendar's controls in its page header: from 768 px the other calendars, Previous, Today, Next and the
 * switch; below, one row of Previous, the switch and Next, with Today returned for the shell's bar (`today`),
 * unless the calendar sits in a project's page, whose row keeps Today.
 */
export function useCalendarRangeRow({ mode, date, prev, next, onPrev, onNext, onToday, calendars, inProject }: {
  mode: CalendarRangeMode
  date?: string
  /** Accessible names: "Previous week", "Next month". */
  prev: string
  next: string
  onPrev: () => void
  onNext: () => void
  onToday: () => void
  /** The Calendars toggle (it shows itself only where it belongs). */
  calendars?: ReactNode
  inProject?: boolean
}): { actions: ReactNode; today?: ReactNode } {
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const today = <Button variant="ghost" size="sm" onClick={onToday}>{t('Today')}</Button>
  if (desktop || inProject) {
    return {
      actions: <>
        {calendars}
        <span className="flex items-center" role="group" aria-label={t('Range')}>
          <Button variant="ghost" size="sm" icon="chevron-left" aria-label={prev} onClick={onPrev} />
          {today}
          <Button variant="ghost" size="sm" icon="chevron-right" aria-label={next} onClick={onNext} />
        </span>
        <CalendarRangeSwitch mode={mode} date={date} />
      </>,
    }
  }
  return {
    actions: (
      <span className="flex w-full items-center justify-between gap-2" data-calendar-nav>
        <Button variant="ghost" icon="chevron-left" aria-label={prev} onClick={onPrev} />
        <CalendarRangeSwitch mode={mode} date={date} />
        <Button variant="ghost" icon="chevron-right" aria-label={next} onClick={onNext} />
      </span>
    ),
    today,
  }
}

/**
 * Upstream lists Quarter and Plan in the page's menu (calm-calendar); the fork's range menu lists every
 * view, Days included (fork: calendar-range-menu), so the page's menu adds none.
 */
export function CalendarRangeMenuItems(_: { mode: CalendarRangeMode; date?: string }) {
  return null
}
