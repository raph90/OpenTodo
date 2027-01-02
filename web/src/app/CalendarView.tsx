// Day and Week time-blocking views (OpenSpec `time-blocking`). A pure projection of
// local tasks: a task with a due time is a block at that time, as long as its
// estimate; date-only tasks sit in each day's unscheduled lane. Every placement,
// by pointer or keyboard, is one `updateTask` call (an ordinary field op). Since
// web-component-structure the days come from lib/calendarDays, the live reads from
// lib/liveData, and the columns, agenda, planning list and keys live in ./calendar.
import { Button, DESKTOP_HEADER_QUERY, Icon, MenuItem, PageBody, Tooltip, useMediaQuery } from '../ui'
import { CalendarLoading } from './calendar/calendarLoading'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { lazy } from '../lib/lazy'
import { calendarTasks, dayLoad, DEFAULT_BLOCK_MINUTES, formatTime as toHHMM, PHONE_WEEK_DAYS, placementStart, type GridPrefs } from '../lib/calendar'
import { fitInFrame, frameTarget, framesByDate, useFrames, type PlacedFrame } from '../lib/frames'
import { clampSlotMinutes, slotAt, slotCapacity, slotKey, slotName, type SlotView } from '../lib/slots'
import { calendarDays, calendarOrder, type DayData } from '../lib/calendarDays'
import { useOnline } from '../lib/online'
import { CalendarsToggle } from './calendar/CalendarsToggle'
import { CalendarShowMenu } from './calendar/CalendarShowMenu'
import { useCalendarShow } from './calendar/useCalendarShow'
import { dueFromView, formatDate, formatShort, isWeekendDate, viewedTask } from '../lib/dates'
import { formatMinutes } from '../lib/duration'
import { getTask, readGridPrefs, useCalendarShowCompleted, useGridPrefs, useLiveProjects } from '../lib/liveData'
import { saveGridPrefs } from '../lib/localData'
import { useActivityMap } from '../lib/activityMap'
import type { CalendarSubscription, EventCommand, Task } from '../lib/types'
import { isEventDrag, useCalendarDrag, type DragState, type DropTarget } from './calendarDrag'
import { useCalendarEvents } from './calendar/eventActions'
import { eventGhost, type GridEvent } from './calendar/eventGrid'
import { estimateWithUndo, rescheduleWithUndo, setDueWithUndo, spanWithUndo } from './undoable'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { CalendarRangeMenuItems, useCalendarRangeRow } from './CalendarRange'
import { placement as placementSignal } from './signals'
import { useWide } from '../ui'
import { setPanelTaskId, usePanelTaskId } from './panel'
import { gridWidth, daysShown, rememberCalendarMode } from '../lib/calendarMode'
import { useToday, useViewerZone } from './useViews'
import { RevealedEventFallback } from './CalendarEvents'
import { NO_TASKS } from '../lib/liveTasks'
import { useCalendarLiveTasks } from '../lib/allWorkspaces'
import { t } from '../lib/i18n'
import { act } from './actionError'
import { DayColumn, DayHeader, dayLoadProjections, HourGutter } from './calendar/DayColumn'
import { formatTime, type Placement, type Preview } from './calendar/grid'
import { GridScaleContext } from './calendar/gridScale'
import { useGridZoom } from './calendar/useGridZoom'
import { PlanSplit, usePlanActions, usePlanPanel, type PlanActions } from './calendar/PlanPanel'
import { TapPlaceBar, usePlacementReturn, useTapPlace, type PlaceFrom } from './calendar/tapPlace'
import { useCalendarKeys } from './calendar/useCalendarKeys'
import { WeekAgenda } from './calendar/WeekAgenda'
import { SlotDialogHost } from './calendar/SlotDialogHost'
import { settleOn, stepPeriod, useCalendarPeriod, useScrollDays } from './calendar/scrollDays'
import { requestFrames } from './calendar/framesRequest'
import { CalendarPageHeader, useCalendarChrome, useCalendarSidePanel, useDrawn } from './calendar/useCalendarChrome'
import { useCalendarGo } from './calendar/scope'
import type { AddGestures, HueOf } from './calendar/DayColumn'
import { CalendarCompletedToggle } from './calendar/CalendarCompletedToggle'
import { CalendarScaleItems } from './calendar/CalendarScaleItems'
import { commitActivityDrop, viewTaskOf } from './calendar/activityDrop'
import { activityOfDrag } from '../lib/scheduleActivity'
import { commitSlotDrop, newSlotFor, useSlotIndex, useSlotViews, withSlotLoad } from './calendar/useCalendarSlots'
import { CalendarStatus } from './calendar/CalendarStatus'
import { useCalendarFeeds } from './calendar/useCalendarFeeds'
import { meetingsByDay, type DayMeetings } from './calendar/meetingCapacity'
import { useNowMinutes } from './calendar/useNowMinutes'
import { useReplanPreview, type ReplanPreviewState } from './calendar/useReplanPreview'
import type { ProjectionHue, ReplanGhosts } from './calendar/DayColumn'
import { commitHabitDrop, commitProjectionDrop, placedSeveral, severalSeriesOf, useCalendarProjections } from './calendar/projections'
import { KeptSlotDay } from './calendar/keptSlotDay'
import { commitTimeBlockDrop, timeBlockAsTask } from './calendar/timeBlockDrop'
import { blockTaskId } from '../lib/timeBlockEdits'
import { useCalendarTaskMenu } from './calendar/taskMenu'
import { bandLayout, startExtend, uniqueSpans, usePreloadSpanDrag, useSpanEditable } from './calendar/spanModel'
import { ALL_DAY_CAP, useAllDayExpanded } from './calendar/allDayExpanded'
import { LANE_REGION_MAX, useCompactLane } from './calendar/laneFold'
import { setAllDayFold, useAllDayFold } from './calendar/allDayFold'

// The re-plan bar and sheet load only when someone re-plans (replan-the-day).
const ReplanPreview = lazy(() => import('./calendar/ReplanPreview'))
// Span bars load when a span is on screen (multi-day-tasks).
const SpanBand = lazy(() => import('./calendar/SpanBand').then((m) => ({ default: m.SpanBand })))

/** Live preferences of this device (Dexie meta, never synced); MonthView and the settings read them too. */
export { useGridPrefs }

/**
 * Plan from this frame (calendar-frames D4): the first free 15-minute start inside the
 * target occurrence that holds the task (30 minutes without an estimate) around the
 * day's other timed tasks and busy events; null without a target on screen or a fit.
 */
function frameFit(task: Task, days: readonly DayData[]): { date: string; start: number } | null {
  const target = frameTarget.get()
  const day = target ? days.find((d) => d.date === target.date) : undefined
  if (!target || !day) return null
  const busy = [...[...day.blocks.values()].filter((b) => b.id !== task.id), ...[...day.events.values()].filter((e) => !e.event.free)]
  const start = fitInFrame(target, busy, task.estimate_minutes || DEFAULT_BLOCK_MINUTES)
  return start === null ? null : { date: target.date, start }
}

/** Placement mode (`s`): a ghost the keys move, placed with Enter. */
function usePlacement(dates: string[], today: string, prefs: GridPrefs, date: string | undefined, setSelectedId: (id: string) => void, inFrame: (task: Task) => { date: string; start: number } | null) {
  const [placing, setPlacing] = useState<Placement | null>(null)
  const startPlacing = useCallback((task: Task, onDate?: string, gridPrefs: GridPrefs = prefs) => {
    if (task.completed_at) return
    // Plan from this frame (calendar-frames D4): the first free start inside the frame that fits.
    const framed = onDate ? null : inFrame(task)
    if (framed) {
      setPlacing({ taskId: task.id, date: framed.date, start: framed.start })
      setSelectedId(task.id)
      return
    }
    const d = onDate ?? (task.due?.date && dates.includes(task.due.date) ? task.due.date : dates.includes(today) ? today : dates[0])
    const now = new Date()
    setPlacing({ taskId: task.id, date: d, start: placementStart(task, d, today, now.getHours() * 60 + now.getMinutes(), gridPrefs) })
    setSelectedId(task.id)
  }, [dates, today, prefs, setSelectedId, inFrame])

  // `s` from a list sends a task here (placement mode). Read the row and the preferences
  // directly: on first render the live queries have not delivered yet.
  const startRef = useRef(startPlacing)
  startRef.current = startPlacing
  useEffect(() => {
    const take = () => {
      const id = placementSignal.take()
      if (!id) return
      void Promise.all([getTask(id), readGridPrefs()]).then(([task, gridPrefs]) => {
        if (task && !task.deleted_at && !task.completed_at) startRef.current(viewedTask(task), date ?? today, gridPrefs)
      })
    }
    take()
    return placementSignal.subscribe(take)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- subscribe once; date/today are read when a placement request arrives
  return { placing, setPlacing, startPlacing }
}

function useCalendarScrollTarget(selectedId: string | null, placing: Placement | null) {
  useEffect(() => {
    const id = placing ? 'placement-ghost' : selectedId
    if (id) document.querySelector(`[data-cal-id="${id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [selectedId, placing])
}

export function CalendarView({ mode, date }: { mode: 'day' | 'week' | 'days'; date?: string }) {
  const today = useToday()
  const nowMinutes = useNowMinutes()
  const anchor = date ?? today
  // The Week view starts on the preferred first day (date-time-preferences D5).
  const { resolved } = useDateTimeFormat()
  const prefs = useGridPrefs()
  // Below 640 px the Week is an agenda grouped by day, or a three-day grid chosen on this device (#2724).
  const wide = useWide(), phone = mode === 'week' && !wide, phoneGrid = phone && !!prefs.phoneWeekGrid, agenda = phone && !phoneGrid
  const shownDays = daysShown.use(), span = mode === 'day' ? 1 : mode === 'days' ? shownDays : phoneGrid ? PHONE_WEEK_DAYS : 7, { period, dates, scrolledWeek } = useCalendarPeriod(mode, span, anchor, resolved.weekStart, wide)
  const showCompleted = useCalendarShowCompleted()

  const projects = useLiveProjects()
  const liveTasks = useCalendarLiveTasks()
  const loaded = liveTasks !== undefined, rawTasks = liveTasks ?? NO_TASKS // Until loaded the grid draws its frame only, never empty days (state-fixes).
  // The grid shows every due in the viewer's zone (absolute-datetimes): zoned dues
  // are converted here and edits are converted back with dueFromView.
  const zone = useViewerZone()
  const allTasks = useMemo(() => rawTasks.map((tk) => viewedTask(tk, zone)), [rawTasks, zone])
  const rawMap = useMemo(() => new Map(rawTasks.map((item) => [item.id, item])), [rawTasks]), activityMap = useActivityMap()
  const taskMap = useMemo(() => new Map(allTasks.map((task) => [task.id, task])), [allTasks])
  const chrome = useCalendarChrome(allTasks, projects, { projections: true }) // Colour by, the filter, the project scope, adding with the pointer (calendar-clarity)
  const shown = useMemo(() => calendarTasks(allTasks, projects, dates[0], dates[dates.length - 1], showCompleted), [allTasks, projects, dates, showCompleted])
  const { drawn, hidden, deadlines: dated } = useDrawn(chrome, shown, allTasks, projects, dates[0], dates[dates.length - 1]) // capacity counts `shown`, the grid draws `drawn` (D4)

  const from = dates[0], to = dates[dates.length - 1]
  const feeds = useCalendarFeeds(from, to)
  const online = useOnline()
  // Slots (calendar-slots): one block per slot with the tasks it shows, which are not drawn again.
  const show = useCalendarShow(taskMap) // the Show menu (fork: calendar-show-filter)
  const { slotViews, obstacles, allSlots } = useSlotViews(dates, taskMap, today, loaded, show), deadlines = useMemo(() => show.deadlines(dated), [show, dated])
  const { projections, hue: projectionHue, own, placesSeveral } = useCalendarProjections({ raw: rawTasks, viewed: taskMap, projects, keeps: chrome.keeps, reminderInstances: true, hueOf: chrome.color.hueOf, today, from, to, zone, own: { drawn, shown } })
  const inHabit = useCallback((task: Task) => !!task.habit || (!!task.series_id && !!taskMap.get(task.series_id)?.habit), [taskMap]) // a habit or its day record joins the slot its time falls in (fork: habits-in-slots)
  const days = useMemo(() => withSlotLoad(calendarDays(dates, show.drawn(own.drawn), feeds.visibleEvents, zone, slotViews, show.projections(projections), inHabit), allSlots), [dates, own.drawn, feeds.visibleEvents, zone, slotViews, projections, inHabit, show, allSlots])
  const { slotIndex, heldBy } = useSlotIndex(allSlots)
  const [keptDate, setKeptDate] = useState<string | null>(null), [keptDay, setKeptDay] = useState<DayData | undefined>(undefined) // the open slot's day once the grid no longer shows it (fork: slot-dialog)
  const taskOrder = useMemo(() => calendarOrder(days), [days])
  const frameRows = useFrames() // Frames (calendar-frames): background bands of the shown days, never part of the order or capacity.
  const frames = useMemo(() => framesByDate(show.frames ? frameRows : [], dates), [frameRows, dates, show.frames])
  const inFrame = useCallback((task: Task) => frameFit(task, calendarDays(dates, own.drawn, feeds.visibleEvents, zone, allSlots, projections, inHabit)), [dates, own.drawn, feeds.visibleEvents, zone, allSlots, projections, inHabit]) // every task, hidden or not: a frame plan never double-books
  // Busy event minutes per day, when this device counts meetings (meeting-aware-capacity).
  const meetings = useMemo(() => meetingsByDay(dates, feeds.visibleEvents, {
    count: prefs.countEvents, eventsShown: feeds.eventsShown, subscriptions: feeds.subs.length, win: feeds.win, online, zone,
  }), [dates, feeds.visibleEvents, prefs.countEvents, feeds.eventsShown, feeds.subs.length, feeds.win, online, zone])

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const placements = useMemo(() => new Map(show.drawn(own.drawn).flatMap(({ placement }) => placement ? [[placement.id, placement] as const] : [])), [own.drawn, show]) // drawn only: a hidden habit is no keyboard target
  const selectedPlacement = selectedId ? placements.get(selectedId) : undefined
  useCalendarSidePanel(selectedPlacement?.seriesId ?? (selectedId && taskMap.has(selectedId) ? selectedId : null))
  // Changeable events of connected calendars join the selection order (calendar-event-edits D7).
  const { events, order, eventCommands, commitEvent } = useCalendarEvents(days, taskOrder, zone, setSelectedId)
  const openId = usePanelTaskId()
  const setOpenId = setPanelTaskId
  const { placing, setPlacing, startPlacing } = usePlacement(period, today, prefs, date, setSelectedId, inFrame)
  const [expanded, setExpanded] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const dragBusy = useRef(() => false), zoom = useGridZoom(scroller, prefs, !agenda, mode, dragBusy) // the time grid's zoom, held during a drag (fork: calendar-zoom)
  // The Calendar destination remembers Day or Week on this device (ux-overhaul).
  useEffect(() => rememberCalendarMode(mode), [mode])

  /** The planning-list task being placed with the keys, to give focus back to the list after. */
  const placeFrom = useRef<PlaceFrom | null>(null), fromPanel = useRef<string | null>(null)
  const commit = useCallback((taskId: string, target: DropTarget) => {
    if (commitActivityDrop(taskId, target, toHHMM, { onDone: setSelectedId })) { if (placeFrom.current?.id === taskId) placeFrom.current.placed = true; return } // fork: plan-activities; focus moves on to the next row
    const task = taskMap.get(taskId); if (task?.completed_at) return
    const stored = rawMap.get(taskId)?.due
    // Slots (calendar-slots D3, D5): a slot moved or resized, a task dropped on one, a row dragged out.
    if (commitSlotDrop(taskId, target, { slotIndex, heldBy, task, stored, zone })) {
      if (target.type !== 'into-slot' && fromPanel.current !== taskId) setSelectedId(taskId); fromPanel.current = null
      return
    }
    if (!task) return
    if (placeFrom.current?.id === taskId) placeFrom.current.placed = true
    if (target.type === 'into-slot') return
    if (target.type === 'slot') {
      const time = toHHMM(target.start)
      if (task.due?.date !== target.date || task.due?.time !== time) act(setDueWithUndo(taskId, dueFromView(stored, { date: target.date, time })))
    } else if (target.type === 'lane') {
      if (task.due?.date !== target.date || task.due?.time) act(setDueWithUndo(taskId, dueFromView(stored, { date: target.date })))
    } else if (target.type === 'resize-start') {
      // The upper edge: a new start and the estimate that keeps the end, one change with Undo (GitHub issue 355).
      const time = toHHMM(target.start)
      if (task.due?.time !== time || target.estimate !== task.estimate_minutes) act(rescheduleWithUndo(taskId, dueFromView(stored, { date: target.date, time })!, target.estimate))
    } else if (target.estimate !== task.estimate_minutes) {
      act(estimateWithUndo(taskId, target.estimate))
    }
    if (fromPanel.current === taskId) fromPanel.current = null; else setSelectedId(taskId) // from the panel: it stays on the parent
  }, [taskMap, rawMap, slotIndex, heldBy, zone])
  // Where the planning list covers the calendar: tap a list task, then a time (plan-list-tap-to-place D1–D4).
  const tap = useTapPlace(!agenda, !!placing, (id) => {
    planActions.current.onPlace(id)
    return placeFrom.current?.id === id && (placeFrom.current.tap = true)
  }, (d, start) => { if (placing) commit(placing.taskId, { type: 'slot', date: d, start }); setPlacing(null) })

  // After a placement from the list: focus back on it, or for a tap placement the list itself back (D2).
  usePlacementReturn(placing, placeFrom, scroller, tap.end)

  const { drag, start } = useCalendarDrag({ pxPerMinute: zoom.scale, scroller, busy: dragBusy, onDrop: (id, target, habitDate, copy) => {
    const placed = placements.get(id), key = placed?.key, several = severalSeriesOf(id, today, placesSeveral) // a placement by its record's id, an overdue row by its projection (calendar-habit-placements D4)
    if (commitHabitDrop(taskMap.get(several ?? id) ?? (key !== undefined ? taskMap.get(placed!.seriesId) : undefined), target, today, toHHMM, several ? today : habitDate, key)) return
    if (isEventDrag(id)) commitEvent(id, target)
    else if (commitTimeBlockDrop(id, target, !!copy, rawMap)) setSelectedId(blockTaskId(id))
    else if (!commitProjectionDrop(id, target, toHHMM, setSelectedId)) commit(id, target)
  } })
  const startDrag = useCallback<typeof start>((event, info) => {
    fromPanel.current = null; if (!taskMap.get(info.taskId)?.completed_at) start(event, info) // every drag starts without the panel's origin
  }, [taskMap, start])
  // The planning list lives in the shell's panel slot (time-blocking, app-shell): its
  // actions read the latest handlers through this ref.
  const planActions = useRef<PlanActions>({ onPointerDown: () => {}, onPlace: () => {}, onOpen: () => {} })
  usePlanActions(planActions)
  const { planOpen, togglePlan } = usePlanPanel()

  const go = useCalendarGo()
  const goTo = useCallback((d: string) => go(mode, d === today ? undefined : d), [go, mode, today])
  /** Keep a moved task in view: follow it to another day or week. */
  const follow = useCallback((d: string) => {
    if (!period.includes(d)) goTo(d)
  }, [period, goTo])

  // Re-plan the rest of the day (replan-the-day): the entry, the live proposal, the preview.
  const rp = useReplanPreview({ today, dates: period, nowMinutes, tasks: allTasks, rawMap, projects, hueOf: chrome.color.hueOf, prefs, events: feeds.visibleEvents, obstacles,
    eventsUsed: feeds.eventsShown && feeds.subs.length > 0, win: feeds.win, online, zone, loaded, goTo })
  // Where the header has its own row the bar sits in its lead line and the grid shows ghosts; below, a bottom sheet (design D8).
  const desktopHead = useMediaQuery(DESKTOP_HEADER_QUERY)
  const previewing = !!rp.proposal
  // While the preview is open dragging and placing wait (design D4).
  const dragStart: typeof startDrag = useCallback((...args) => { if (!previewing) startDrag(...args) }, [previewing, startDrag])

  useCalendarKeys({
    mode, span, anchor, today, nowMinutes, prefs, days, order, taskMap, selectedId, selectedPlacement, setSelectedId, openId, setOpenId, canEdit: useSpanEditable(),
    placing, setPlacing, expanded, setExpanded, commit, startPlacing, goTo, follow, slots: show.slots ? slotIndex : undefined, events, commitEvent,
    replan: previewing ? { apply: rp.apply, cancel: rp.cancel } : null,
    // `q` adds on the focused day without a time (calendar-clarity D2).
    onQuickAdd: (d) => chrome.add.add({ date: d }),
  })

  // Keep the selection (or the placement ghost) on screen.
  useCalendarScrollTarget(selectedId, placing)

  // A selected task hidden behind a "+N" marker opens that marker's list.
  useEffect(() => {
    if (!selectedId) return
    for (const d of days) {
      const o = d.layout.overflow.find((x) => x.ids.some(id => (d.blocks.get(id)?.placement?.id ?? id) === selectedId))
      if (o) setExpanded(`${d.date}:${o.start}`)
    }
  }, [selectedId, days])

  const title = mode === 'day'
    ? formatDate(anchor, 'heading', resolved)
    : `${formatShort(period[0])} – ${formatShort(period[period.length - 1])}`
  const projected = drag && projections.find((p) => p.habit && p.id === drag.taskId)
  const dragTask = drag ? viewTaskOf(projected?.seriesId ?? placements.get(drag.taskId)?.seriesId ?? drag.taskId, taskMap, activityMap) ?? timeBlockAsTask(drag.taskId, taskMap) : undefined
  const dragSlot = drag ? slotIndex.get(drag.taskId) : undefined
  // Placing over a slot: Shift+Enter adds the task to it (calendar-slots D7).
  const placingSlot = placing ? slotAt(slotViews.get(placing.date), placing.start) : null
  /** New slot (calendar-slots "Create slots"): the focused day, the next free quarter hour, 30 minutes. */
  const newSlotHere = () => act(newSlotFor({ selectedDate: selectedId ? (selectedPlacement?.date ?? taskMap.get(selectedId)?.due?.date ?? slotIndex.get(selectedId)?.slot.date) : null,
    dates: period, days: calendarDays(dates, own.drawn, feeds.visibleEvents, zone, allSlots, projections, inHabit), today, nowMinutes, startHour: prefs.startHour, zone })) // around hidden items too
  const placingTask = placing ? viewTaskOf(placing.taskId, taskMap, activityMap) : undefined

  // `s` on a task in the planning list (GitHub issue 352): the grid takes the keys
  // (arrows move the ghost, Enter places, Esc cancels), then focus goes back to the list:
  // to the next task after Enter, to the same one after Esc.
  planActions.current = {
    onPointerDown: (e, id, from) => { dragStart(e, { taskId: id, kind: 'move' }); fromPanel.current = from === 'panel' ? id : null },
    onPlace: (id) => {
      fromPanel.current = null; const task = viewTaskOf(id, taskMap, activityMap) // `s` from the list: no panel origin; an activity is placed as a new task (fork: plan-activities)
      if (!task || task.completed_at || previewing) return
      const row = document.querySelector(`[data-tray-task="${activityOfDrag(id) ?? id}"]`)?.closest('li')
      const next = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector<HTMLElement>('[data-tray-task]')?.dataset.trayTask ?? null
      placeFrom.current = { id, next, placed: false }
      startPlacing(task)
      scroller.current?.focus({ preventScroll: true })
    },
    onOpen: (id) => setOpenId(id),
    onTap: tap.onTap,
    onEscape: () => { if (!placing) return false; setPlacing(null); return true },
  }
  const select = (id: string) => setSelectedId(id), open = (id: string) => { setSelectedId(id); setOpenId(placements.get(id)?.seriesId ?? id) }
  // A task's right-click menu, as in a list (calendar-task-menu); a lifted drag keeps the right-click.
  const taskMenu = useCalendarTaskMenu(useCallback((id: string) => rawMap.has(blockTaskId(id)), [rawMap]), setOpenId, !!drag)
  const step = (dir: 1 | -1) => goTo(stepPeriod(period, dir, scrolledWeek))
  useScrollDays(scroller, dates, period.length, wide, () => !!drag || !!placing, (first) => goTo(settleOn(first, mode === 'week' && span === 7)))
  const { color: { hueOf } } = chrome, gestures: AddGestures | undefined = previewing ? undefined : chrome.add

  const status = previewing && desktopHead
    ? <Suspense fallback={null}><ReplanPreview variant="bar" {...previewProps(rp, taskMap, today)} /></Suspense>
    : rp.missed > 0 && !placing ? <span className="inline-flex max-w-full flex-wrap items-center gap-x-3">
      <CalendarStatus status={feeds.status} online={online} fetchedAt={feeds.win?.fetchedAt} subs={feeds.subs} />
      <ReplanEntry count={rp.missed} onStart={rp.start} />
    </span>
      : <CalendarStatus placing={tap.tapping ? null : placing /* the tap bar says it (phone-split-planning D3) */} placingTask={placingTask} placingSlot={placingSlot ? slotName(placingSlot.slot) : undefined} status={feeds.status} online={online} fetchedAt={feeds.win?.fetchedAt} subs={feeds.subs} />
  const meta = chrome.chip ? <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-2">{chrome.chip}{status}</span> : status
  const overflow = <>
    <CalendarRangeMenuItems mode={mode} date={date} />
    <CalendarsToggle shown={feeds.eventsShown} subs={feeds.subs} menu /><CalendarShowMenu eventsShown={feeds.eventsShown} calendars={feeds.subs.length > 0} menu />
    <CalendarCompletedToggle shown={showCompleted} />{!agenda && <CalendarScaleItems scale={zoom.scale} zoomTo={zoom.zoomTo} />}
    <MenuItem label={planOpen ? t('Hide the planning list') : t('Plan from a list')} icon="list" description={t('Drag tasks onto a time, or press s on one')} onSelect={() => chrome.plan(planOpen, togglePlan)} />
    {rp.missed > 0 && !previewing && <MenuItem label={t('Re-plan the rest of the day')} icon="calendar-clock" data-replan-item onSelect={rp.start} />}
    <MenuItem label={t('Frames…')} icon="rows-2" description={t('Shade the hours you keep for one kind of work')} data-frames-item onSelect={() => requestFrames()} />
    <MenuItem label={t('New slot')} icon="layers" description={t('One block for several small tasks')} data-new-slot onSelect={newSlotHere} />
    {phone && <MenuItem label={t('Time grid')} icon="calendar-clock" checked={phoneGrid} data-phone-week-grid onSelect={() => act(saveGridPrefs({ ...prefs, phoneWeekGrid: !phoneGrid }))} />}
    {chrome.overflow}
  </>
  const range = useCalendarRangeRow({
    mode, date, inProject: !!chrome.scope,
    calendars: <><CalendarsToggle shown={feeds.eventsShown} subs={feeds.subs} /><CalendarShowMenu eventsShown={feeds.eventsShown} calendars={feeds.subs.length > 0} /></>,
    prev: mode === 'day' ? t('Previous day') : phoneGrid || mode === 'days' ? t('Previous days') : t('Previous week'),
    next: mode === 'day' ? t('Next day') : phoneGrid || mode === 'days' ? t('Next days') : t('Next week'),
    onPrev: () => step(-1), onNext: () => step(1), onToday: () => goTo(settleOn(today, false)),
  })

  return (
    <CalendarLoading.Provider value={!loaded}><PageBody width="full" flush className="page-fill flex select-none flex-col" data-calendar-page={mode} aria-busy={!loaded || undefined} onContextMenu={taskMenu.onContextMenu}>
        {taskMenu.element}
        <CalendarPageHeader chrome={chrome} title={title} meta={meta} actions={range.actions} today={range.today} overflow={overflow} />
        {/* Below 900 px the open planning list shares the space under the header with the grid (phone-split-planning D2). */}
        <SlotDialogHost days={days} kept={keptDate && !dates.includes(keptDate) ? keptDay : undefined} onKeep={setKeptDate} onOpenTask={open}>{keptDate && !dates.includes(keptDate) && <KeptSlotDay date={keptDate} inputs={{ allTasks, rawTasks, taskMap, projects, chrome, show, showCompleted, today, zone, loaded, inHabit }} onDay={setKeptDay} />}<PlanSplit gridShown={!agenda}>

        {/* Focusable, so the grid scrolls with the keyboard even when no block is in view (axe scrollable-region-focusable). */}
        <div ref={scroller} className="ui-scroller add-room-end relative min-h-0 flex-1 overflow-auto outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
          style={wide ? { touchAction: 'pan-x pan-y', scrollSnapType: 'x mandatory', scrollPaddingInlineStart: '3rem' } : agenda ? undefined : { touchAction: 'pan-y', overflowX: 'hidden' }} data-calendar-scroller data-main-scroller data-scroll-x={wide || undefined} tabIndex={0} role="region" aria-label={mode === 'day' ? t('Day calendar') : t('Week calendar')}>
          {agenda ? (
            <WeekAgenda days={days} today={today} frames={frames} taskMap={taskMap} hueOf={hueOf} projectionHue={projectionHue} deadlines={deadlines} selectedId={selectedId} subMap={feeds.subMap} zone={zone}
              onSelect={select} onOpen={open} onAdd={(d) => chrome.add.add({ date: d })} dayLength={prefs.dayLength}
              loadOf={(d) => dayLoad(own.shown, d.date, prefs.dayLength, meetings?.get(d.date)?.minutes ?? 0, slotCapacity([...d.slots.values()]), dayLoadProjections(d))} />
          ) : (
            <GridScaleContext value={zoom.scale}><CalendarGrid mode={mode} days={days} today={today} nowMinutes={nowMinutes} prefs={prefs} shown={own.shown} meetings={meetings} frames={frames} taskMap={taskMap} rawMap={rawMap} hueOf={hueOf} projectionHue={projectionHue} deadlines={deadlines} hidden={hidden} gestures={gestures} dragSlot={dragSlot}
              subMap={feeds.subMap} zone={zone} selectedId={selectedId} expanded={expanded} setExpanded={setExpanded} drag={drag} dragTask={dragTask}
              placing={placing} placingTask={placingTask} replanFor={previewing && desktopHead ? rp.ghostsFor : undefined} onSelect={select} onOpen={open} onDragStart={dragStart}
              onTapTime={tap.onTapTime} events={events} eventCommands={eventCommands} /></GridScaleContext>
          )}
        </div>
        {tap.tapping && placingTask && <TapPlaceBar title={placingTask.title} onCancel={() => setPlacing(null)} />}
        </PlanSplit></SlotDialogHost>

      {previewing && !desktopHead && <Suspense fallback={null}><ReplanPreview variant="sheet" {...previewProps(rp, taskMap, today)} /></Suspense>}

      {chrome.element}
      <RevealedEventFallback events={feeds.visibleEvents} subMap={feeds.subMap} zone={zone} />
      {drag && (dragTask || dragSlot) && (
        <DragLabel x={drag.x} y={drag.y} title={dragSlot ? slotName(dragSlot.slot) : dragTask!.title || t('Untitled')}
          detail={drag.target?.type === 'into-slot' ? slotName(slotIndex.get(slotKey(drag.target.slotId))?.slot ?? { title: '' }) : dragDetail(drag.target)} />
      )}
    </PageBody></CalendarLoading.Provider>
  )
}

/**
 * The time a drag lands on, first: "11:00", "unscheduled", or a resize's end and length
 * ("12:30 · 1h 30m"), so a long title never hides it (GitHub issue #3009).
 */
function dragDetail(target: DropTarget | null): string {
  switch (target?.type) {
    case 'slot': return formatTime(target.start)
    case 'lane': return t('unscheduled')
    case 'resize': return `${formatTime(target.start + target.estimate)} · ${formatMinutes(target.estimate)}`
    case 'resize-start': return `${formatTime(target.start)} · ${formatMinutes(target.estimate)}`
    default: return ''
  }
}

/** The label that follows the pointer during a drag: the detail stays whole, the title truncates. */
function DragLabel({ x, y, title, detail }: { x: number; y: number; title: string; detail: string }) {
  return (
    <div className="pointer-events-none fixed z-overlay flex max-w-64 gap-1 whitespace-nowrap rounded-control bg-accent px-2 py-1 text-meta text-on-accent shadow-2" style={{ /* physical: follows the pointer */ left: x + 12, top: y + 12 }} data-drag-label>
      {detail && <span className="max-w-[75%] shrink-0 truncate tabular-nums" data-drag-detail>{detail} ·</span>}
      <span className="min-w-0 truncate">{title}</span>
    </div>
  )
}

/**
 * "3 blocks behind · Re-plan" in the header's lead line (replan-the-day D4). It wraps
 * rather than scroll the page sideways at 320 px in German (GitHub issue #2326).
 */
function ReplanEntry({ count, onStart }: { count: number; onStart: () => void }) {
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-1" data-replan-entry>
      <span>{t('{n, plural, one {# block behind} other {# blocks behind}}', { n: count })}</span>
      <span aria-hidden>·</span>
      <Button variant="ghost" size="sm" className="px-1 py-0 text-accent" onClick={onStart} data-replan-start>{t('Re-plan')}</Button>
    </span>
  )
}

function previewProps(rp: ReplanPreviewState, taskMap: Map<string, Task>, today: string) {
  return {
    proposal: rp.proposal!, taskMap, today, choice: rp.choice, onChoice: rp.setChoice,
    calendarsUnavailable: rp.calendarsUnavailable, onApply: rp.apply, onCancel: rp.cancel,
  }
}

function CalendarGrid({ mode, days, today, nowMinutes, prefs, shown, meetings, frames, taskMap, rawMap, hueOf, projectionHue, deadlines, hidden, gestures, subMap, zone, selectedId, expanded, setExpanded, drag, dragTask, dragSlot, placing, placingTask, replanFor, onTapTime, onSelect, onOpen, onDragStart, events, eventCommands }: {
  /** Changeable events by block id, and their queued changes by event id (calendar-event-edits). */
  events: Map<string, GridEvent>
  eventCommands: Map<string, EventCommand>
  /** The stored rows by id: span writes keep the due's time and zone (multi-day-tasks). */
  rawMap: Map<string, Task>
  /** The slot being dragged or resized (calendar-slots D5). */
  dragSlot?: SlotView
  mode: 'day' | 'week' | 'days'
  days: DayData[]
  today: string
  nowMinutes: number
  prefs: GridPrefs
  shown: Task[]
  meetings: Map<string, DayMeetings> | null
  frames: Map<string, PlacedFrame[]>
  taskMap: Map<string, Task>
  hueOf: HueOf
  projectionHue: ProjectionHue
  /** Deadline markers per date (calendar-clarity D1). */
  deadlines: Map<string, Task[]>
  /** Tasks the filter hides per date. */
  hidden: Map<string, number>
  gestures?: AddGestures
  subMap: Map<string, CalendarSubscription>
  zone?: string
  selectedId: string | null
  expanded: string | null
  setExpanded: (key: string | null) => void
  drag: DragState | null
  dragTask?: Task
  placing: Placement | null
  placingTask?: Task
  /** The re-plan preview's ghosts of a day, while it is open on the grid. */
  replanFor?: (date: string) => ReplanGhosts | null
  /** During a tap placement: a tap on a day's time places the task there (plan-list-tap-to-place D3). */
  onTapTime?: (date: string, start: number) => void
  onSelect: (id: string) => void
  onOpen: (id: string) => void
  onDragStart: ReturnType<typeof useCalendarDrag>['start']
}) {
  /** The ghost of a drag, a resize or a placement on this day. */
  const previewFor = (d: DayData): Preview | null => {
    if (drag && isEventDrag(drag.taskId)) return eventGhost(drag, events, d.date)
    if (drag && dragSlot) {
      const title = slotName(dragSlot.slot)
      if (drag.target?.type === 'slot' && drag.target.date === d.date) return { id: 'drag-ghost', start: drag.target.start, length: dragSlot.end - dragSlot.start, title }
      if (drag.target?.type === 'resize' && dragSlot.slot.date === d.date) return { id: 'drag-ghost', start: dragSlot.start, length: clampSlotMinutes(drag.target.estimate), title, resize: true }
      return null
    }
    if (drag && dragTask && drag.target?.type === 'slot' && drag.target.date === d.date) {
      return { id: 'drag-ghost', start: drag.target.start, length: dragTask.estimate_minutes ?? 30, title: dragTask.title }
    }
    const resized = drag && dragTask && drag.target?.type === 'resize' && dragTask.due?.date === d.date ? d.blocks.get(dragTask.id) ?? d.timeBlocks.get(dragTask.id)?.block : undefined
    if (drag?.target?.type === 'resize' && dragTask && resized) return { id: 'drag-ghost', start: resized.start, length: drag.target.estimate, title: dragTask.title, resize: true }
    if (drag?.target?.type === 'resize-start' && dragTask && drag.target.date === d.date) return { id: 'drag-ghost', start: drag.target.start, length: drag.target.estimate, title: dragTask.title, resize: true }
    if (placing && placingTask && placing.date === d.date) return { id: 'placement-ghost', start: placing.start, length: placingTask.estimate_minutes ?? 30, title: placingTask.title }
    return null
  }
  // Spans (multi-day-tasks D3): one band across the columns, between the day names and the all-day strip.
  const dates = days.map((d) => d.date)
  const spans = uniqueSpans(days.map((d) => d.spans))
  const allDayOpen = useAllDayExpanded()
  // On a touch screen or a narrow window the lanes fold and scroll inside a capped region (GitHub issue 775).
  const compact = useCompactLane()
  const wide = useWide()
  const { pieces: cappedPieces, hiddenOn } = bandLayout(dates, spans, ALL_DAY_CAP)
  const spanRowsOn = (date: string) => cappedPieces.filter((p) => p.first <= date && date <= p.last).length
  // The whole all-day section folds to one row of counts (calendar-allday-fold D2); a selected item of it shows it (D5).
  const foldChoice = useAllDayFold()
  // Folding can switch header layouts, which remounts the toggle: give it its focus back.
  const refocusFold = useRef(false)
  const inSection = selectedId !== null && days.some((d) => d.lane.some((tk) => tk.id === selectedId) || d.spans.some((sp) => sp.id === selectedId) || (deadlines.get(d.date) ?? []).some((tk) => tk.id === selectedId) || d.allDay.some((ev) => `event:${ev.id}` === selectedId))
  const folded = foldChoice === 'closed' && !inSection
  const foldedCount = (d: DayData) => d.allDay.length + (deadlines.get(d.date)?.length ?? 0) + spanRowsOn(d.date) + (hiddenOn.get(d.date) ?? 0) + d.lane.length + d.laneProjected.length
  const editable = useSpanEditable()
  usePreloadSpanDrag(true)
  const extend = (e: React.PointerEvent, task: Task) => {
    if (editable(task)) startExtend(e, rawMap.get(task.id) ?? task, (patch) => { act(spanWithUndo(task.id, patch)); onSelect(task.id) })
  }
  const header = (d: DayData, part: 'all' | 'head' | 'body') => (
    <DayHeader key={d.date} part={part} day={d} today={today} tasks={shown} meetings={meetings?.get(d.date) ?? null} prefs={prefs} showName={mode !== 'day'} selectedId={selectedId} subMap={subMap} zone={zone}
      laneTarget={drag?.target?.type === 'lane' && drag.target.date === d.date} onSelect={onSelect} onOpen={onOpen}
      onPointerDown={(e, id) => onDragStart(e, { taskId: id, kind: 'move', habitDate: placedSeveral(taskMap.get(id)) ? today : undefined })} hueOf={hueOf} projectionHue={projectionHue}
      deadlines={deadlines.get(d.date)} hidden={hidden.get(d.date) ?? 0} gestures={gestures}
      spanRows={spanRowsOn(d.date)} spanHidden={hiddenOn.get(d.date) ?? 0} onExtend={extend} compact={compact} dropping={!!drag} folded={folded ? foldedCount(d) : undefined} />
  )
  // The label is the section's fold (calendar-allday-fold D1): no new row, nothing added to the header.
  // The gutter stays at the start edge while the days scroll sideways (calendar-scroll-days).
  // The all-day row is drawn only while some day of the range uses it, or as the drop target of a drag (calm-calendar D2).
  const rowShown = !!drag || spans.length > 0 || days.some((d) => d.lane.length + d.laneProjected.length + d.allDay.length + (deadlines.get(d.date)?.length ?? 0) > 0)
  const gutter = (label: boolean) => (
    <div className="sticky start-0 z-raised flex w-12 shrink-0 bg-surface text-faint">
      {label && (
        // The whole gutter cell is the control, so a thumb finds it (interface guide: touch targets).
        <Tooltip label={t('All day')}>
          <button type="button" data-all-day-fold aria-expanded={!folded} aria-label={t('All day')} onClick={() => { refocusFold.current = true; setAllDayFold(foldChoice === 'closed' ? null : 'closed') }}
            ref={(el) => { if (el && refocusFold.current) { refocusFold.current = false; el.focus() } }}
            className="flex min-h-7 w-full touch-manipulation items-start justify-center pt-1.5 hover:text-muted focus-visible:outline-2 focus-visible:outline-focus pointer-coarse:min-h-11">
            <Icon name="chevron-down" size="sm" className={folded ? '-rotate-90' : ''} />
          </button>
        </Tooltip>
      )}
    </div>
  )
  return (
    <div className="min-w-full" style={{ width: wide ? gridWidth(mode, days.length / 3, 3) : '100%' }}>
      {/* Sticky header: day name, capacity, the span band, the all-day strip and the unscheduled lane of each column. */}
      {(spans.length === 0 || folded) && (!compact || folded) ? (
        <div className="sticky top-0 z-sticky flex border-b border-default bg-surface">
          {gutter(rowShown)}
          {days.map((d) => header(d, 'all'))}
        </div>
      ) : (
        <div className="sticky top-0 z-sticky border-b border-default bg-surface" data-span-header={spans.length > 0 ? '' : undefined}>
          <div className="flex">{gutter(rowShown)}{days.map((d) => header(d, 'head'))}</div>
          {spans.length > 0 && (
            <div className="flex">
              {gutter(false)}
              <Suspense fallback={null}><SpanBand days={dates} spans={spans} today={today} variant={mode === 'day' ? 'day' : 'week'} maxLanes={dates.some((d) => allDayOpen.has(d)) ? Infinity : ALL_DAY_CAP}
                selectedId={selectedId} hueOf={hueOf} projectionHue={projectionHue} drags onSelect={onSelect} onOpen={onOpen} stored={(id) => rawMap.get(id)}
                columnLines className="min-w-0 flex-1 pt-1" /></Suspense>
            </div>
          )}
          {compact ? (
            // The all-day strips and lanes scroll inside a capped region, so the hour grid keeps most of the screen.
            // The gutter sits outside the lanes' own scroller, so it stays put as the days scroll sideways.
            <div className="flex">{gutter(false)}<div className="flex min-w-0 flex-1 overflow-y-auto overscroll-contain" data-lane-region style={{ maxHeight: LANE_REGION_MAX }}>{days.map((d) => header(d, 'body'))}</div></div>
          ) : <div className="flex">{gutter(false)}{days.map((d) => header(d, 'body'))}</div>}
        </div>
      )}

      {/* Its own stacking layer, below the sticky header: the now line and ghosts never paint over the lanes (GitHub issue 775). */}
      <div className="isolate flex" data-calendar-grid>
        <HourGutter />
        {days.map((d) => (
          <DayColumn key={d.date} day={d} prefs={prefs} isToday={d.date === today} isPast={d.date < today} isWeekend={mode === 'week' && isWeekendDate(d.date)} canComplete={editable} nowMinutes={nowMinutes} taskMap={taskMap} hueOf={hueOf} projectionHue={projectionHue} gestures={gestures}
            subMap={subMap} zone={zone} selectedId={selectedId} draggingId={drag?.taskId ?? null} slotDrop={drag?.target?.type === 'into-slot' ? drag.target.slotId : null} expanded={expanded} setExpanded={setExpanded}
            preview={previewFor(d)} replan={replanFor?.(d.date)} frames={frames.get(d.date)} onTapTime={onTapTime} onSelect={onSelect} onOpen={onOpen} onDragStart={onDragStart}
            eventCommands={eventCommands} />
        ))}
      </div>
    </div>
  )
}
