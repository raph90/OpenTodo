// The phone navigation (OpenSpec change ux-overhaul, app-shell "Phone navigation"):
// below 768 px a bottom tab bar with three destinations (by default Inbox, Today and Upcoming
// in the user's destination order; each device may choose others, fork: tab-bar-choice), and a floating add button that opens quick add as a
// bottom sheet; the drawer opens from the top bar's menu button (precision-phone D3).
// Both hide while a sheet is open and on the task page; tabs are 56 px tall (`TAB_HEIGHT`)
// and sit above the bottom safe area. The bar and the add button stay in place
// while the page scrolls (calm-steady-bar).
import { Icon } from '../ui'
import { forwardRef, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { t } from '../lib/i18n'
import { playHaptic } from '../lib/haptics'
import { useOpenTasks } from '../lib/liveTasks'
import { logicalToday } from '../lib/dates'
import { requestQuickAddSheet } from './QuickAddSheet'
import { nextTimedToday, useTabCounts } from './tabCounts'
import { openTaskPage } from './taskTrail'
import { navigate, projectsTabRoute, type Route } from './router'
import { TAB_FRAME, TAB_HEIGHT, tabBarFrame } from './phoneFrame'
import { TAB_META, tabActive, tabLabel, useTabBarTabs } from './tabBarTabs'
import type { TabChoice } from '../lib/tabBar'
import { type FrameChrome, reportChrome, setFrameActions } from './nativeFrame'

/** The bar's height (a 56 px tab and its 4 px padding each side); it floats at `--tab-bar-bottom` (index.css). */
export const TAB_BAR_HEIGHT_REM = 4
/** The room under the content: from the bar's top to the screen's bottom as measured, the full bar until it is. */
export const TAB_BAR_ROOM = `var(--tab-bar-h, calc(${TAB_BAR_HEIGHT_REM}rem + var(--tab-bar-bottom)))`

/**
 * Publishes the bar's height, safe area included, as `--tab-bar-h` on the root, frame
 * as it changes, so rows stay visible up to its edge.
 */
function useTabBarRoom(bar: { current: HTMLElement | null }): void {
  useLayoutEffect(() => {
    const el = bar.current
    if (!el) return
    const root = document.documentElement.style
    // From the bar's top to the screen's bottom: the bar floats, so its own height leaves out the gap under it.
    // A bar that is not drawn (hidden from 48 rem up) takes no room: its box is empty, and its top of 0 would read as the whole screen.
    const publish = () => { const r = el.getBoundingClientRect(); root.setProperty('--tab-bar-h', r.height ? `${Math.max(0, innerHeight - r.top)}px` : '0px') }
    publish()
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(publish) : null
    observer?.observe(el, { box: 'border-box' })
    return () => { observer?.disconnect(); root.removeProperty('--tab-bar-h') }
  }, [bar])
}

function useTabs() {
  return useTabBarTabs().map((id) => ({ id, label: id === 'inbox' ? t('Inbox', { context: 'tab' }) : id === 'upcoming' ? t('Upcoming', { context: 'tab' }) : tabLabel(id), icon: TAB_META[id].icon }))
}

/** How long a press on a tab is held before it does the tab's hold (phone-delight D7). */
export const TAB_HOLD_MS = 450

/**
 * The hold of a tab (phone-delight D7): after TAB_HOLD_MS without the finger moving away it
 * plays a tick and runs `act`; the click that ends the press is then not the tab's tap.
 */
function useTabHold() {
  const held = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const cancel = () => clearTimeout(timer.current)
  return {
    held,
    props: (act: (() => void) | undefined) => act ? {
      onPointerDown: (e: ReactPointerEvent) => {
        held.current = false
        if (e.button !== 0) return
        cancel()
        timer.current = setTimeout(() => { held.current = true; playHaptic('tick'); act() }, TAB_HOLD_MS)
      },
      onPointerUp: cancel, onPointerLeave: cancel, onPointerCancel: cancel,
      // The system's long-press menu would cover what the hold opens.
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    } : {},
  }
}

/**
 * What each tab does (app-shell "Phone navigation"): a tap opens its destination or Search, a hold
 * on Today opens the day's next timed task (else Today) and on Inbox opens the Inbox with
 * quick add. The web tab bar and the native frame's (native-chrome-android D4) share it.
 * The fork's web bar has no Search tab (fork: three-tabs), so it passes no `onSearch`.
 */
export function useTabActions(onSearch?: () => void): { tap: (id: string) => void; holds: Record<string, (() => void) | undefined> } {
  const open = useOpenTasks()
  return {
    tap: (id) => {
      if (id === 'projects') navigate(projectsTabRoute())
      else if (id === 'search') onSearch?.()
      else if (Object.hasOwn(TAB_META, id)) navigate(TAB_META[id as TabChoice].route())
    },
    holds: {
      today: () => { const next = nextTimedToday(open, logicalToday(), new Date()); if (next) openTaskPage(next.id, { from: '/today', label: t('Today') }); else navigate({ view: 'today' }) },
      inbox: () => { navigate({ view: 'inbox' }); setTimeout(() => requestQuickAddSheet(), 0) },
    },
  }
}

export function TabBar({ route, withAdd = false }: { route: Route; withAdd?: boolean }) {
  const tabs = useTabs()
  const nav = useRef<HTMLElement>(null)
  useTabBarRoom(nav)
  const counts = useTabCounts()
  const hold = useTabHold()
  const { tap: tapTab, holds } = useTabActions()
  return (
    <>
    {/* The content fades into the page under the bar, so a row's text does not show through it (phone-calm D8). */}
    <div aria-hidden data-tab-fade className="pointer-events-none fixed inset-x-0 bottom-0 z-panel h-[calc(var(--tab-bar-h,5rem)+1.5rem)] bg-linear-to-t from-canvas via-canvas/80 to-transparent md:hidden" />
    <nav ref={nav} aria-label={t('Primary destinations')} data-tab-bar
      className={tabBarFrame(withAdd)}>
      {tabs.map((item) => {
        const active = tabActive(item.id, route)
        const onClick = () => { if (hold.held.current) { hold.held.current = false; return } tapTab(item.id) }
        // The current tab's screen lists its tasks: no count there (phone-calm D8).
        const count = active ? 0 : item.id === 'inbox' ? counts.inbox : item.id === 'today' ? counts.today : 0
        return (
          <button key={item.id} type="button" onClick={onClick} {...hold.props(holds[item.id])} data-tab={item.id} data-focus-key={`tab-${item.id}`} aria-current={active ? 'page' : undefined}
            className={`${TAB_FRAME} text-hint press-selected select-none [-webkit-touch-callout:none] ${TAB_HEIGHT} ${active ? 'bg-raised text-accent shadow-2' : 'text-muted'}`}>
            <span className="relative flex">
              <Icon name={item.icon} size="md" />
              {/* Open tasks there: one accent dot on the icon, never a filled count (state-fixes); the name says the number. */}
              {count > 0 && <span aria-hidden data-tab-count={count} data-dot className="absolute -top-0.5 -end-1 h-1.5 w-1.5 rounded-full bg-accent" />}
            </span>
            {/* The tabs are icons (calm-mobile D2): the word stays the tab's name for assistive technology. */}
            <span data-tab-label className="sr-only">{item.label}</span>
            {count > 0 && <span className="sr-only">{`, ${t('{n, plural, one {# task} other {# tasks}}', { n: count })}`}</span>}
          </button>
        )
      })}
    </nav>
    </>
  )
}

/**
 * The touch tablet's rail (calm-mobile, "Tablet bar and panel"): the menu that opens the
 * sidebar as a drawer, Search, the tab bar's three destinations, Projects and Add, as one floating
 * pill on the leading edge. The tabs are the tab bar's, in the person's order.
 */
export function TabletRail({ route, onMenu, onSearch, onAdd }: { route: Route; onMenu: () => void; onSearch: () => void; onAdd: () => void }) {
  const tabs = [...useTabs(), { id: 'projects', label: t('Projects'), icon: 'folder' } as const]
  const counts = useTabCounts()
  const button = 'flex size-12 items-center justify-center rounded-full press-selected focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
  return (
    <nav aria-label={t('Primary destinations')} data-tablet-rail
      className="fixed inset-s-[calc(0.75rem+var(--safe-start))] top-1/2 z-bar flex -translate-y-1/2 flex-col items-center gap-1 rounded-full border border-default bg-surface/90 p-1.5 shadow-3 backdrop-blur-xl dark:bg-raised/90">
      <button type="button" onClick={onMenu} aria-label={t('Open menu')} data-rail-menu className={`${button} text-muted`}><Icon name="menu" size="md" /></button>
      <button type="button" onClick={onSearch} aria-label={t('Search')} aria-haspopup="dialog" data-rail-search className={`${button} text-muted`}><Icon name="search" size="md" /></button>
      <span aria-hidden className="my-1 w-6 border-t border-soft" />
      {tabs.map((item) => {
        const active = item.id === 'projects' ? route.view === 'projects' || route.view === 'project' : tabActive(item.id, route)
        const count = active ? 0 : item.id === 'inbox' ? counts.inbox : item.id === 'today' ? counts.today : 0
        return (
          <button key={item.id} type="button" onClick={() => navigate(item.id === 'projects' ? projectsTabRoute() : TAB_META[item.id].route())} data-rail-tab={item.id} aria-current={active ? 'page' : undefined}
            className={`${button} relative ${active ? 'bg-raised text-accent shadow-2 dark:bg-surface' : 'text-muted'}`}>
            <Icon name={item.icon} size="md" />
            {count > 0 && <span aria-hidden data-dot className="absolute top-2.5 end-2.5 h-1.5 w-1.5 rounded-full bg-accent" />}
            <span className="sr-only">{item.label}{count > 0 ? `, ${t('{n, plural, one {# task} other {# tasks}}', { n: count })}` : ''}</span>
          </button>
        )
      })}
      <button type="button" onClick={onAdd} aria-label={t('Add task')} aria-haspopup="dialog" data-rail-add className={`${button} mt-1 bg-accent text-on-accent press-accent-hover`}><Icon name="plus" size="md" /></button>
    </nav>
  )
}

/** The floating add button above the tab bar; the sheet it opens is anchored to it. */
/** On Notes it starts a note (`note`, notes-home) and on Habits a habit (`habit`, phone-steady-places D1): the one add of that phone screen. */
export const AddButton = forwardRef<HTMLButtonElement, { onClick: () => void; open: boolean; kind?: 'task' | 'note' | 'habit' }>(function AddButton({ onClick, open, kind = 'task' }, ref) {
  const task = kind === 'task'
  return (
    <button ref={ref} type="button" onClick={onClick} aria-label={kind === 'note' ? t('New note') : kind === 'habit' ? t('New habit') : t('Add task')} aria-haspopup={task ? 'dialog' : undefined} aria-expanded={task ? open : undefined} data-add-button={kind === 'task' ? '' : kind} data-focus-key="add-button"
      className={`fixed inset-e-[calc(0.75rem+var(--safe-end))] z-bar flex h-16 w-16 items-center justify-center rounded-full bg-accent text-on-accent shadow-3 press-accent-hover md:hidden`}
      style={{ bottom: 'var(--tab-bar-bottom)' }}>
      <Icon name="plus" size="lg" />
    </button>
  )
})

/**
 * In the native frame (native-chrome-android D3, D4) the app draws the tab bar and the add
 * button: this hands it what the web ones do (never minimised: calm-steady-bar), and keeps the room the native bar takes under the last row (`--tab-bar-h`).
 */
export function FramedChrome({ onSearch, onDrawer, onQuickAdd, chrome, insetBottom }: { onSearch: () => void; onDrawer: () => void; onQuickAdd: () => void; chrome: FrameChrome; insetBottom: number }) {
  const { tap, holds } = useTabActions(onSearch)
  const latest = useRef({ tap, holds, onDrawer, onQuickAdd })
  latest.current = { tap, holds, onDrawer, onQuickAdd }
  useLayoutEffect(() => setFrameActions({
    tab: (id, hold) => { const l = latest.current; const act = hold ? l.holds[id] : undefined; if (act) act(); else l.tap(id) },
    openDrawer: () => latest.current.onDrawer(),
    openQuickAdd: () => latest.current.onQuickAdd(),
  }), [])
  const { shown, minimised, add, addTask = false } = chrome
  // The page's header has Search, so the frame's bar ends with Projects (calm-mobile D2).
  useLayoutEffect(() => { reportChrome({ shown, minimised, add, addTask, projects: true }) }, [shown, minimised, add, addTask])
  // The room under the last row: the native bar's, where it is shown.
  useLayoutEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--tab-bar-h', `${shown ? insetBottom : 0}px`)
    return () => void root.removeProperty('--tab-bar-h')
  }, [shown, insetBottom])
  return null
}
