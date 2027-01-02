// The command bar's entities (tasks, projects, labels, views, Settings) from local
// rows, shared by the bar and by PaletteWarmer, which prepares their search text
// before the bar first opens (list-rendering-at-scale D6).
import { useEffect, useMemo } from 'react'
import { ensureSearchEvents } from '../../lib/calendarFeeds'
import { eventSecondary, searchableEvents } from '../../lib/eventSearch'
import { useShowEvents, useVisibleCalendarEvents } from '../../lib/liveData'
import { useGoalLinkRows, useGoalRows, usePersonRows, useWorkspaceState } from '../../lib/localData'
import { useGoalsEnabled } from '../../lib/goalPrefs'
import { usePeopleEnabled } from '../../lib/peoplePrefs'
import type { Goal, GoalLink, Label, Project, Task, User, View } from '../../lib/types'
import { Partition, type WorkspaceState } from '../../lib/workspaces'
import { prepareCached } from '../../ui'
import { useViewerZone } from '../useViews'
import { workspaceLabel } from '../workspaceNav'
import { labelOf, secondaryOf, type Entry } from './entries'
import { buildEntries, type IndexSource } from './index'

/** The workspace a task or project lives in, named in All workspaces or when it is not the current one (workspaces); undefined with one workspace. */
export function elsewhereOf(state: WorkspaceState, everyProject: readonly Project[], everyTask: readonly Task[]): IndexSource['elsewhere'] {
  if (state.list.length <= 1) return undefined
  const p = new Partition(state.defaultId, state.list.map((w) => w.id), everyProject as Project[], everyTask as Task[])
  const here = p.own(state.current)
  const names = new Map(state.list.map((w) => [w.id, workspaceLabel(w.name, w.default)]))
  return (kind: 'task' | 'project', row: { id: string }) => {
    const ws = kind === 'task' ? p.taskRow(row as Task) : p.project(row.id)
    // In All workspaces every result names its workspace (all-workspaces D7).
    return ws === here && !state.all ? undefined : names.get(ws)
  }
}

const NO_GOALS: Goal[] = []
const NO_LINKS: GoalLink[] = []

export function usePaletteEntities(user: User | null, today: string, projects: Project[], labels: Label[], views: View[], tasks: Task[], searching = true): Entry[] {
  const workspaceState = useWorkspaceState()
  const people = usePersonRows(usePeopleEnabled())
  // With Goals off, no goal or link is read (PR 226 review).
  const goalsOn = useGoalsEnabled()
  const goalRows = useGoalRows(goalsOn)
  const linkRows = useGoalLinkRows(goalsOn)
  const goals = goalsOn ? goalRows : NO_GOALS
  const goalLinks = goalsOn ? linkRows : NO_LINKS
  // The current workspace's tasks and projects only, every shown workspace's in All workspaces,
  // where each result names its workspace (workspace-search-scope, GitHub issue #3209).
  const elsewhere = useMemo(() => (workspaceState.all ? elsewhereOf(workspaceState, projects, tasks) : undefined), [workspaceState, projects, tasks])
  // The entities do not follow the text typed (ctx does): built once per data change,
  // so the combobox folds their text once (performance-10k).
  const events = usePaletteEvents(today, searching)
  return useMemo(() => buildEntries({ tasks, projects, labels, views, people, goals, goalLinks, user, today, elsewhere, events }),
    [tasks, projects, labels, views, people, goals, goalLinks, user, today, elsewhere, events])
}

/** Folds an entry's text as the bar's combobox does (label; secondary text and keywords), into the shared cache. */
export function prepareEntry(e: Entry): void {
  prepareCached(labelOf(e), [secondaryOf(e, false), e.keywords].filter(Boolean).join(' '))
}

/**
 * The cached calendar events Search lists (calendar-event-search): none while events are hidden
 * on this device, none of a calendar hidden in this workspace, each series once. Opening Search
 * tops the cache up to the server's window; nothing typed is sent.
 */
function usePaletteEvents(today: string, searching: boolean) {
  const show = useShowEvents()
  // What the Calendar draws: enabled calendars not hidden here, less hidden events and series.
  const { events, subMap } = useVisibleCalendarEvents()
  const zone = useViewerZone()
  // Only while Search is the bar's mode: a bar opened in Add asks nothing (PR 207 review).
  useEffect(() => { if (show && searching) void ensureSearchEvents(today) }, [show, searching, today])
  return useMemo(() => {
    if (!show) return []
    return searchableEvents(events, today, zone).map(({ ev, day }) => {
      const calendar = subMap.get(ev.subscriptionId)?.name
      return { ev, day, calendar, secondary: eventSecondary(ev, day, today, calendar, zone) }
    })
  }, [show, events, subMap, today, zone])
}
