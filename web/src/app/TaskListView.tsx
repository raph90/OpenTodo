// The task list (Inbox, Today, Upcoming, Someday, Anytime, Completed, Assigned to me,
// projects and labels) as the desktop draws it. The list's wiring is the hook
// useListScreen (./task-list/useListScreen, OpenSpec changes web-component-structure
// and phone-lists D1), shared with the phone list; this file draws the header, the add
// row, the rows (TaskRow) and the bodies for the list, the board and the timeline.
import { TodayPlanSlot } from './task-list/TodayPlan'
import { TodayStrip } from './habits/TodayStrip'
import { useDayEntryRenderer } from './today/useDayEntryRenderer'
import { TodayPins } from './today/TodayPins'

/** Up next beside Today's date line on desktop (fork: today-timeline), outside the first load. */
const UpNextLead = lazy(() => import('./today/UpNext'))
import { CloseDayRow } from './CloseDayRow'
import { Suspense, useMemo, useRef, type CSSProperties } from 'react'
import { datesClash, roadmapEditor, roadmapRows } from '../lib/projectDates'
import { navigate } from './router'
import type { TimelineGroup } from './TimelineView'
import { TodayPeopleSlot } from './people/TodayPeopleSlot'
import { GoalTrackerStrip } from './goals/GoalTrackers'
import { lazy, preloadable } from '../lib/lazy'
import { ProjectCalendarLayout } from './task-list/listExtras'
import { t } from '../lib/i18n'
import { flatRow, hasSubLabelTasks, subLabelTrail, subProjectLead } from '../lib/listGroups'
import { canEditProject, canEditTasks, roleOf } from '../lib/sharing'
import { LOGBOOK_PAGE } from '../lib/logbook'
import { setCompletedDisplay } from '../lib/completedDisplay'
import { withHabitSlots } from '../lib/rowSlots'
import type { AccountRole, Task } from '../lib/types'
import { frameKind, hueFor, PAGE_FRAME, Skeleton, useFinePointer } from '../ui'
import { UrgencyContext } from './useUrgency'
import { BulkActionsMenu, ListReorderContext, SelectionBar } from './bulk/BulkActions'
import { EarlierActions } from './task-list/EarlierActions'
import { setPanelTaskId as setOpenId } from './panel'
import { ProjectHeader } from './ProjectHeader'
import { ProjectNote } from './ProjectNote'
import { LinkedRefs } from './Markdown'
import { useListSwipe } from './task-list/RowSwipe'
import { QuickAdd } from './QuickAdd'
import { QUICK_ADD_DRAFT_KEYS } from './quickadd/draft'
import { AddSection } from './Sections'
import { INBOX_HOME } from '../lib/sections'
import { SubProjectsGroup } from './SubProjects'
import { CompleteParentPrompt, EmptyState, FilteredEmpty, HiddenNote, ListPageActions, MissingTarget, phoneGroups, placeholderFor, ReadOnlyQuickAdd, RowPickerDialogs } from './task-list/ListChrome'
import { GroupedList, LogbookMore, useRowRenderer } from './task-list/ListGroups'
import { STICKY_QUICK_ADD, useStickyQuickAdd } from './task-list/stickyQuickAdd'
import { useAddLines } from './task-list/belowLine'
import type { ListRoute } from './task-list/useListModel'
import { useListScreen } from './task-list/useListScreen'
import { ListHeader } from './task-list/ListHeader'
import { TodayAgenda } from './calendar/TodayAgenda'
import { UpcomingEventsNote } from './calendar/UpcomingAgenda'
import { RoutinesInboxSlot } from './routines/InboxSlot'
import { isReusable } from '../lib/reusable'
// The project's notes under its tasks (project-notes-together D2): a chunk of its own, with the notes table.
const ProjectNotesGroup = lazy(() => import('./ProjectNotesGroup'))



/**
 * The list's frame (page-rhythm D3): a project is a layout page (one 80 rem frame for
 * list, board and timeline; its list spans 72 rem); every other list is standalone.
 * Both start at the column's left edge, so opening the panel moves neither (list-stays-still).
 */
function useListFrame(layoutPage: boolean, full: boolean, fieldColumns: boolean) {
  const width = full ? 'full' as const : fieldColumns || layoutPage ? 'wide' as const : 'list' as const
  // A list of rows reads in a 64 rem column on a very wide surface (wide-screen-list D1); a board, a timeline and Columns keep the surface.
  return { width, kind: frameKind(width, layoutPage ? 'layout' : 'standalone'), read: !full && !fieldColumns }
}

/** Today's Earlier group header actions (page-rhythm D6). */
const earlierActions = (ids: readonly string[]) => <EarlierActions ids={ids} />


/** With the Completed group on (project-completed-section), sections offer no "n completed" of their own. */
const NO_DONE: Map<string, Task[]> = new Map()

// The Completed view's controls load with the view (completed-view-review: bundle budget).
// A project's timeline layout loads with it (fetched ahead by the shell once idle).
const TimelineView = preloadable(() => import('./TimelineView').then((m) => ({ default: m.TimelineView })))
// A project's board layout loads with it too (fetched ahead by the shell once idle).
const BoardView = preloadable(() => import('./BoardView').then((m) => ({ default: m.BoardView })))
const CompletedProjectChips = preloadable(() => import('./completed/CompletedProjectChips'))
export const preloadLayouts = () => Promise.all([TimelineView.preload(), BoardView.preload()])

export function TaskListView({ route, userId, userRole }: { route: ListRoute; userId?: string; userRole?: AccountRole }) {
  const s = useListScreen(route, userId, userRole)
  const {
    m, workspaceName, rows, taskGroups, groups, columns, board, timeline, projectId, today, taskMap, isReadOnly, viewMode,
    upcomingCal, selectedId, setSelectedId, currentColumn, setCurrentColumn, revealed, setRevealed, collapsedGroups, summarised,
    selection, ticked, contextIds, inline, renderInline, ui, actions, actionsFrom, selectMode, setSelectMode, addingTo, expandedId, rowMenu,
    quickAddRef, listRoot, toggleViewMode, chooseViewMode, toggleSection, dayOrderIds, ownOrder, manual, drag, onAdd, onAddAndOpen, onAddMany,
    setPrompt, acceptPrompt, rowActions, edgeOf, boardGroups, queryFilter, cardNotes, cardCovers, own, selectable, hiddenDone, showCompleted,
    displayControl, completedNarrowed, currentProject, currentLabel, currentPlace, phone, room, phoneActions, meta, methodSubtitle, title, agenda, ready, briefing,
  } = s
  const quickAddRow = useRef<HTMLDivElement>(null)
  // The timeline's roadmap (project-dates): a project's sub-projects as bars above its tasks, moved through the dates rule.
  const roadmap = useMemo(() => {
    const subs = timeline && currentProject ? roadmapRows(currentProject.id, m.projects) : []
    if (!subs.length) return null
    // The parent's dates draw behind the bars; a sub-project sync left outside them is flagged, never moved.
    const band = currentProject!.start_date || currentProject!.deadline ? { from: currentProject!.start_date || null, to: currentProject!.deadline || null } : undefined
    const outside = t("Outside the parent project's dates")
    const clashes = (id: string) => { const p = m.projectMap.get(id); return !!p && datesClash(p, m.projects) }
    const group: TimelineGroup = { key: 'subprojects', heading: t('Sub-projects'), unit: 'projects', band,
      rows: subs.map((task) => ({ task, depth: 0, flag: clashes(task.id) ? outside : undefined })) }
    // Each sub-project's dates follow its own role (PR 162 review), not the parent's task permission.
    return { group, editor: roadmapEditor(new Set(subs.map((r) => r.id)), (id) => canEditProject(roleOf(id, m.memberMap))) }
  }, [timeline, currentProject, m.projects, m.projectMap, m.memberMap])
  // A label board's card leaves out the chip of its column's sublabel, as a sublabel section's row does (nested-labels D7).
  const columnLabel = useMemo(() => (m.labelBoard ? new Map(columns.flatMap((c) => (c.sublabel ? c.cards.map((x) => [x.id, c.sublabel!.id] as const) : []))) : null), [m.labelBoard, columns])
  const slotsOff = useMemo(() => route.view === 'today' ? withHabitSlots(m.slotsOff, groups) : m.slotsOff, [route.view, m.slotsOff, groups])
  const renderEntry = useDayEntryRenderer(route.view === 'today' || route.view === 'upcoming', agenda.cal, m.zone, m.projects, slotsOff, route.view)
  const fine = useFinePointer()
  const renderRow = useRowRenderer({
    view: route.view, labelId: route.view === 'label' ? route.id : undefined, withSubProjectsOf: m.withSubProjects ? projectId ?? undefined : undefined, userId, projectMap: m.projectMap, labelMap: m.labelMap, memberMap: m.memberMap, selectedId, progress: m.progress, blocked: m.blocked, flow: m.flow,
    habits: m.habits, asHabitRow: m.asHabitRow, isReadOnly, board, manual, ownOrder: !!ownOrder, dayOrderIds, treeView: m.treeView || m.nested, dropAt: drag.dropAt, draggingId: drag.draggingId, ticked: selection.ticked,
    showCheckbox: selectMode || (fine && selection.ticked.size > 0), selectMode, fieldColumns: m.fieldColumns, projectFieldDefs: m.projectFieldDefs, siblingPos: m.siblingPos,
    timeColumn: m.timeColumn, slotsOff, rowLayout: m.display?.rowLayout, hidden: m.rowHidden, actions: rowActions, ...useAddLines(rows, ui), edgeOf, cardNotes, cardCovers,
    inlineId: inline?.id ?? null, renderInline, expandedId, swipe: useListSwipe(listRoot, !fine && selection.ticked.size === 0 && !selectMode && !board, rows.length),
    editInPlace: !board && !timeline,
  })
  const pageActions = (
    <ListPageActions route={route} userRole={userRole} rowCount={selectable} extra={displayControl}
      selectMode={selectMode} onSelectMode={() => setSelectMode((v) => !v)} filterKey={m.filterKey} duration={m.duration} onDuration={m.chooseDuration} queryFilter={queryFilter} />
  )
  const frame = useListFrame(route.view === 'project', board || timeline, m.fieldColumns)
  const headerProject = route.view === 'project' ? currentProject : undefined
  const projectCalendar = headerProject && viewMode === 'calendar'
  // Sidebar navigation can replace the header while keeping the quick add row mounted (#2212).
  const quickAddTop = useStickyQuickAdd(quickAddRow, ready && route.view !== 'completed' && !projectCalendar,
    headerProject ? `project:${headerProject.id}` : route.view)
  if (route.view === 'project' && m.projects.length > 0 && !currentProject) return <MissingTarget kind="project" />
  if (route.view === 'label' && m.labels.length > 0 && (!currentLabel || currentLabel.deleted_at)) return <MissingTarget kind="label" />
  if (route.view === 'place' && currentPlace !== undefined && (!currentPlace || currentPlace.deleted_at)) return <MissingTarget kind="place" />
  if (!ready) return <div className="min-w-0 px-page-gutter pt-page-top" data-list-loading />
  if (headerProject && projectCalendar) return <ProjectCalendarLayout project={headerProject} userId={userId} onCycle={toggleViewMode} onChoose={chooseViewMode} />

  return (
    <ListReorderContext.Provider value={s.listReorder}><UrgencyContext.Provider value={m.urgency}><div ref={room} className="min-w-0 px-page-gutter pb-6" data-list-room>
        <div className={PAGE_FRAME} data-page-body={frame.width} data-page-frame={frame.kind} data-page-gutter="outside" data-list-page
          data-page-read={frame.read ? '' : undefined}
          data-page-project={route.view === 'project' ? '' : undefined}>
          {headerProject ? (
            <ProjectHeader project={headerProject} userId={userId} actions={pageActions} subtitle={board ? currentColumn : undefined} extraGroups={boardGroups} print={!board && !timeline}
              phone={phone ? { slots: phoneActions.slots, groups: phoneGroups(phoneActions.projectItems) } : undefined}
              menuGroups={phoneGroups(phoneActions.projectItems.filter((i) => !i.id.startsWith('layout-') && (i.id !== 'select' || !fine)))} />
          ) : (
            <ListHeader route={route} title={title} label={currentLabel} meta={route.view === 'today' && !phone ? <>{meta}<Suspense fallback={null}><UpNextLead listed={s.listedTasks} entries={s.dayEntries} today={today} openTask={(id) => { setSelectedId(id); setOpenId(id) }} /></Suspense></> : meta} subtitle={methodSubtitle} briefing={briefing} actions={pageActions} phone={phone ? phoneActions : null} agenda={agenda.toggle} upcomingEvents={upcomingCal.toggle} />
          )}

          {route.view !== 'completed' && (
            // Sticks under the page header from 768 px, so adding never needs a scroll back up (add-position D4).
            <div ref={quickAddRow} style={{ top: quickAddTop.top, '--below-head-gap': `${quickAddTop.gap}px` } as CSSProperties} className={`mb-3 pb-2 ${STICKY_QUICK_ADD}`} data-quick-add-row>
              {m.projectReadOnly ? <ReadOnlyQuickAdd /> : (
                <QuickAdd ref={quickAddRef} draftKey={QUICK_ADD_DRAFT_KEYS.list} onAdd={onAdd} onAddAndOpen={onAddAndOpen} onAddMany={onAddMany} reuseProjectId={isReusable(currentProject) ? currentProject!.id : null} projectId={route.view === 'project' ? route.id : null} projects={m.projects} labels={m.labels} placeholder={placeholderFor(route, currentProject, currentLabel, currentPlace ?? undefined, workspaceName, phone)} voiceShortcut />
              )}
            </div>
          )}
          {agenda.toggle && <TodayAgenda cal={agenda.cal} today={today} zone={m.zone} />}{m.todayHabits && <TodayStrip tasks={m.allTasks} projects={m.projects} today={today} />}{route.view === 'today' && <><TodayPins today={today} tasks={m.allTasks} /><GoalTrackerStrip today={today} scope="today" /><TodayPeopleSlot today={today} /></>}

          <SelectionBar ids={ticked} onClear={selection.clear} menuOpen={actions.forTicked} row={{ ...s.menuItems, expandedId }}
            onMenuOpenChange={actions.onOpenChange} startPicker={actions.picker} onDone={selectMode ? () => setSelectMode(false) : undefined} />
          {actions.forCursor && selectedId && ( // `.` with nothing ticked: the same menu for the cursor task.
            <BulkActionsMenu ids={[selectedId]} open onOpenChange={actions.onOpenChange} startPicker={actions.picker} anchor={actionsFrom}
              {...s.menuItems} expandedId={expandedId}
              trigger={<span className="sr-only">{t('Actions')}</span>} triggerClassName="sr-only" />
          )}
          {rowMenu.element}

          {route.view === 'project' && currentProject && <><ProjectNote project={currentProject} /><LinkedRefs kind="project" id={currentProject.id} folded /></>}
          {timeline && !roadmap && <SubProjectsGroup groups={subProjectLead(taskGroups) ?? []} projects={m.projects} toggle={m.toggleCollapsed} />}
          {own.length === 0 && !hasSubLabelTasks(taskGroups) && !upcomingCal.hasEvents && !taskGroups.find((g) => g.key === 'all')?.folded && !(board || m.liveSections.length > 0) && (m.duration || m.queryFilter?.query || completedNarrowed
            ? <FilteredEmpty onClear={() => { m.chooseDuration(null); m.queryFilter?.setQuery(''); m.setCompletedQuery(''); if (completedNarrowed) setCompletedDisplay({ projects: [] }) }} />
            // A project led by its Sub-projects group has content at the top: no empty page above it (#3180).
            : subProjectLead(taskGroups) || subLabelTrail(taskGroups) ? null
            : <EmptyState view={route.view} waiting={groups.find((g) => g.key === 'blocked')?.count ?? 0} readOnly={m.projectReadOnly}
                completed={hiddenDone} onShowCompleted={showCompleted} />)}

          {board && (currentProject || m.labelBoard) ? (
            // A label's board (nested-labels D7) has no project: no quick add, section or fold in its columns.
            <Suspense fallback={<Skeleton shape="row" count={4} />}><BoardView project={currentProject} columns={columns} editable={m.projectEditable} addingTo={addingTo} setAddingTo={ui.setAddingTo}
              projects={m.projects} labels={m.labels} renderCard={(task) => { const label = columnLabel?.get(task.id); return renderRow(label ? { ...flatRow(task), implied: { label } } : flatRow(task)) }} onCurrentColumn={currentProject ? setCurrentColumn : undefined} placeholder={drag.placeholder} onFold={currentProject ? toggleSection : undefined} /></Suspense>
          ) : timeline && currentProject ? (
            <Suspense fallback={<Skeleton shape="row" count={4} />}><TimelineView groups={roadmap ? [roadmap.group, ...upcomingCal.groups] : upcomingCal.groups} today={today} zone={m.zone} editable={m.projectEditable} selectedId={selectedId}
              onSelect={setSelectedId} onOpen={(id) => { if (roadmap?.editor.owns(id)) { navigate({ view: 'project', id }); return } setSelectedId(id); setOpenId(id) }} byId={taskMap} hue={hueFor(currentProject.color)}
              editor={roadmap?.editor}
              add={m.sectionsEditable ? { project: currentProject, projects: m.projects, labels: m.labels } : undefined} /></Suspense>
          ) : (
            <>{route.view === 'completed' && <Suspense fallback={null}><CompletedProjectChips tasks={m.allTasks} projects={m.projects} value={m.completedDisplay} /></Suspense>}
            <GroupedList groups={groups} view={route.view} project={currentProject} fieldColumns={m.fieldColumns} projectFieldDefs={m.projectFieldDefs} siblingPos={(m.treeView || m.nested) && !board ? m.siblingPos : undefined} reveal={selectedId} todayDropTarget={ownOrder?.todayDrop?.canEdit} activeTodayDrop={drag.dropGroup}
              contextualDrag={!!drag.draggingId && contextIds.has(drag.draggingId)} dragging={!!drag.draggingId}
              editable={m.sectionsEditable} canEdit={(id) => canEditTasks(roleOf(id, m.memberMap))} renderRow={renderRow} addingTo={addingTo} setAddingTo={ui.setAddingTo} onToggleSection={toggleSection}
              doneBySection={m.showCompleted ? NO_DONE : m.doneBySection} revealed={revealed}
              completed={m.showCompleted ? { tasks: m.completedTasks, rows: m.completedTree, open: m.completedOpen, onToggle: () => m.toggleCollapsed(m.completedKey) } : undefined} toggleCollapsed={m.toggleCollapsed} collapsedGroups={collapsedGroups} projects={m.projects} labels={m.labels}
              earlierActions={route.view === 'today' || m.upcomingToday ? earlierActions : undefined}
              eventsFor={upcomingCal.eventsFor} summarised={summarised} renderEntry={renderEntry}
              onReveal={(key) => setRevealed((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n })} /></>
          )}
          {upcomingCal.hasEvents && <UpcomingEventsNote status={upcomingCal.status} fetchedAt={upcomingCal.fetchedAt} />}
          {own.length > 0 && hiddenDone > 0 && showCompleted && !board && !timeline && <HiddenNote count={hiddenDone} onShow={showCompleted} />}
          {/* Every habit kept: the strip waits under Done today, above Close the day (habits-kept-below). */}
          {m.todayHabits && <TodayStrip tasks={m.allTasks} projects={m.projects} today={today} place="end" />}
          {route.view === 'today' && <><CloseDayRow /><TodayPlanSlot /></>}{route.view === 'inbox' && <RoutinesInboxSlot />}
          {m.logbook && <LogbookMore total={m.logbook.total} limit={m.logbookLimit} onMore={() => m.setLogbookLimit((n) => n + LOGBOOK_PAGE)} />}
          {route.view === 'project' && !board && !timeline && m.projectEditable && <div className="mb-4"><AddSection projectId={route.id} layout="list" /></div>}
          {route.view === 'project' && currentProject && !board && !timeline && <Suspense fallback={null}><ProjectNotesGroup project={currentProject} /></Suspense>}
          {route.view === 'inbox' && <div className="mb-4"><AddSection projectId={INBOX_HOME} layout="list" /></div>}
        </div>
      {ui.prompt && <CompleteParentPrompt parent={ui.prompt} onAccept={acceptPrompt} onDismiss={() => setPrompt(null)} />}
      <RowPickerDialogs assignFor={ui.assignFor} pickerFor={ui.pickerFor} userId={userId} onCloseAssign={() => ui.setAssignFor(null)} onClosePicker={() => ui.setPickerFor(null)} />
    </div></UrgencyContext.Provider></ListReorderContext.Provider>
  )
}
