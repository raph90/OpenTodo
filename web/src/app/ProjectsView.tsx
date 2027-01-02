// All projects (OpenSpec change sidebar-favourites, design D6; projects-table, design
// D1 to D7; project-organization "All projects page"): the whole tree as a table with
// each project's health, progress, open tasks, next due date, people and last change,
// a find field that keeps ancestors, New project and From a template, and the
// archived projects in their own tab. Everything is read from local data, so it works
// offline and follows sync.
import { type ComponentProps, type KeyboardEvent, useEffect, useMemo, useState } from 'react'
import { useAllTaskRows, useMembershipMap, useProjects, useProjectsLoaded } from '../lib/localData'
import { createProject } from '../lib/ops'
import { compareProjects, firstDirection, summarizeProjects, type ProjectSortKey } from '../lib/projectHealth'
import { buildProjectTree, siblingEdges, visibleProjects, type ProjectNode } from '../lib/projects'
import type { Project } from '../lib/types'
import { canEditProject, roleOf } from '../lib/sharing'
import { byArchivedOrder } from '../lib/archive'
import { canTrashTogether } from '../lib/projectsTrash'
import { matchSidebar } from '../lib/sidebarFind'
import { flattenTree } from '../lib/tree'
import { useMinuteNow } from '../lib/timeEntries'
import { t } from '../lib/i18n'
import { Button, DESKTOP_HEADER_QUERY, EmptyState, IconButton, MenuItem, PageBody, PageHeader, Skeleton, Tabs, useMediaQuery } from '../ui'
import { ArchivedProjectsSection } from './ArchivedProjects'
import { NamePrompt } from './NamePrompt'
import { useProjectBulk } from './projectBulk'
import { ProjectsTable, type ProjectsSort } from './ProjectsTable'
import { ProjectsTimeline } from './ProjectsTimeline'
import { createStoredValue, jsonCodec } from '../lib/deviceStorage'
import { navigate } from './router'
import { openedByLaunch } from './startView'
import { requestTemplateDialog } from './TemplateDialogHost'
import { useToday, useViewerZone } from './useViews'
import { composing } from '../lib/composeKey'

/** Whether the page was opened at its archived projects (`/projects#archived`, Settings → Data). */
function wantsArchived(prop?: boolean): boolean {
  return !!prop || (typeof location !== 'undefined' && location.hash === '#archived')
}

/** The tree with every level's siblings in the chosen column's order (design D4). */
function sortedTree(roots: ProjectNode[], cmp: (a: ProjectNode, b: ProjectNode) => number): ProjectNode[] {
  return roots.map((n) => ({ ...n, children: sortedTree(n.children, cmp) })).sort(cmp)
}

/** Table or Timeline: how this device shows the Projects page (projects-timeline). */
const layout = createStoredValue<'table' | 'timeline'>('ot.projects-layout', jsonCodec<'table' | 'timeline'>('table', (v) => (v === 'timeline' || v === 'table' ? v : null)))

export function ProjectsView({ archived }: { archived?: boolean }) {
  const shape = layout.use()
  const all = useProjects()
  const loaded = useProjectsLoaded() !== undefined
  const projects = useMemo(() => visibleProjects(all), [all])
  const archivedIds = useMemo(() => all.filter((p) => p.archived && !p.deleted_at).sort(byArchivedOrder).map((p) => p.id), [all])
  const archivedCount = archivedIds.length
  const tree = useMemo(() => buildProjectTree(projects), [projects])
  const memberMap = useMembershipMap()
  const tasks = useAllTaskRows()
  const today = useToday()
  const zone = useViewerZone()
  const now = useMinuteNow(true)
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  // Folding on this page is its own (Collapse all / Expand all); the page opens with the whole tree.
  const [folded, setFolded] = useState<Set<string>>(() => new Set())
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<ProjectsSort | null>(null)
  const [creating, setCreating] = useState(false)
  // The parent a sub-project is being added to from its row (projects-add-subproject).
  const [subOf, setSubOf] = useState<Project | null>(null)
  const [tab, setTab] = useState<'active' | 'archived'>(() => (wantsArchived(archived) ? 'archived' : 'active'))
  useEffect(() => {
    // A link to #archived while the page is open changes only the fragment.
    const reveal = () => { if (wantsArchived(archived)) setTab('archived') }
    reveal()
    window.addEventListener('hashchange', reveal)
    return () => window.removeEventListener('hashchange', reveal)
  }, [archived])

  const everyRow = useMemo(() => flattenTree(tree.roots, () => false), [tree])
  const found = useMemo(() => (query.trim() ? matchSidebar(query, {
    rows: everyRow.map((n) => ({ id: n.id, parent: n.parent, name: n.item.name })), labels: [], views: [],
  }) : null), [query, everyRow])
  // A folded row sums its sub-projects, an expanded one counts its own (project-organization "Open task counts").
  const summaries = useMemo(
    () => summarizeProjects({ projects: all, tasks, today, now, zone, rollUp: (id) => !found && folded.has(id) }),
    [all, tasks, today, now, zone, found, folded],
  )
  const rows = useMemo(() => {
    const roots = sort ? sortedTree(tree.roots, (a, b) => compareProjects(sort.key, sort.dir,
      { name: a.item.name, summary: summaries.get(a.id) }, { name: b.item.name, summary: summaries.get(b.id) }, zone)) : tree.roots
    const shown = flattenTree(roots, (id) => !found && folded.has(id))
    return found ? shown.filter((n) => found.projects.has(n.id)) : shown
  }, [tree, sort, summaries, zone, folded, found])
  const dimmed = useMemo(() => (found ? new Set(rows.filter((n) => !found.matched.has(n.id)).map((n) => n.id)) : undefined), [found, rows])
  // Archive several at once (archive-several-projects): the projects the user may archive can be ticked.
  const rowIds = useMemo(() => rows.map((n) => n.id), [rows])
  // Several to the Trash, and several restored from the Archived tab (trash-several-projects).
  const tickable = (id: string) => canEditProject(roleOf(id, memberMap))
  const trashable = (id: string) => canTrashTogether(id, memberMap)
  const activeBulk = useProjectBulk(rowIds, tickable, trashable)
  const archivedBulk = useProjectBulk(archivedIds, tickable, trashable, true)
  const bulk = tab === 'active' ? activeBulk : archivedBulk

  const fold = (id: string, on: boolean) => setFolded((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n })
  // A project and every ancestor unfolded, so the project's children show.
  const unfoldTo = (id: string) => setFolded((s) => {
    const n = new Set(s)
    const parent = new Map(everyRow.map((r) => [r.id, r.parent]))
    for (let cur: string | null | undefined = id, left = parent.size + 1; cur && left > 0; cur = parent.get(cur), left--) n.delete(cur)
    return n
  })
  // First click sorts in the column's natural direction, the second reverses it, the third returns to your own order.
  const onSort = (key: ProjectSortKey) => setSort((s) => (s?.key !== key ? { key, dir: firstDirection(key) }
    : s.dir === firstDirection(key) ? { key, dir: s.dir === 1 ? -1 : 1 } : null))
  const onFindKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (composing(e)) return
    if (e.key === 'Enter' && found?.order[0]) { e.preventDefault(); navigate({ view: 'project', id: found.order[0].id }) }
    else if (e.key === 'Escape' && query) { e.preventDefault(); e.stopPropagation(); setQuery('') }
    else if (e.key === 'ArrowDown') { e.preventDefault(); document.querySelector<HTMLElement>('[data-projects-table] [data-project-open]')?.focus() }
  }
  // The find field takes focus where a keyboard is likely (`g r`, then type); a touch screen keeps its keyboard closed.
  // Opened as the start view at launch, focus stays where the browser put it, so shortcuts still work (start-view-all-projects D7).
  const [launched] = useState(openedByLaunch)
  const autoFocus = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches && tab === 'active' && !launched

  return (
    <PageBody width="list" data-testid="projects-page">
      {/* A phone has one add in its bar and the template in the menu, never a row of buttons under the title (header-diet). */}
      <PageHeader title={t('Projects')} meta={projects.length} help="projects" barActions={!desktop}
        actions={desktop ? <>
          <Button variant="secondary" size="sm" icon="copy" onClick={requestTemplateDialog}>{t('From a template…')}</Button>
          <Button variant="primary" size="sm" icon="plus" onClick={() => setCreating(true)}>{t('New project')}</Button>
        </> : <IconButton icon="plus" size="sm" label={t('New project')} className="touch-target" onClick={() => setCreating(true)} />}
        overflow={<>
          {!desktop && <MenuItem label={t('From a template…')} icon="copy" onSelect={requestTemplateDialog} />}
          {shape === 'table'
            // The timeline's rows have no ticks: a selection made in the table does not carry over (PR 166 review).
            ? <MenuItem label={t('Show as timeline')} icon="calendar-range" onSelect={() => { activeBulk.clear(); layout.set('timeline') }} />
            : <MenuItem label={t('Show as table')} icon="list" onSelect={() => layout.set('table')} />}
          <MenuItem label={t('Collapse all')} icon="chevrons-down-up" onSelect={() => setFolded(new Set(tree.nodes.keys()))} />
          <MenuItem label={t('Expand all')} icon="chevrons-up-down" onSelect={() => setFolded(new Set())} />
          {(tab === 'active' ? projects.length > 0 && shape === 'table' : archivedCount > 0) && <>{bulk.selectItem}{bulk.selectAllItem}</>}
        </>} />
      <ProjectTabs archived={archivedCount} label={t('Projects')} value={tab} rowClassName="ui-tab-row-soft"
        onChange={(id) => {
          // Each tab has its own selection; a tick on one is not acted on from the other.
          bulk.clear()
          setTab(id as 'active' | 'archived')
          // The fragment follows the tab, so a reload or a shared link opens the same one.
          history.replaceState(history.state, '', id === 'archived' ? '#archived' : location.pathname + location.search)
        }}
        tabs={[{ id: 'active', label: t('Active'), count: projects.length }, { id: 'archived', label: t('Archived'), count: archivedCount }]}>
        {tab === 'active' ? <>
          <div className="mb-3 max-w-sm">
            <input className="ui-input" type="search" placeholder={t('Find a project…')} aria-label={t('Find a project')} value={query}
              onChange={(e) => setQuery(e.target.value)} onKeyDown={onFindKey} autoFocus={autoFocus} enterKeyHint="go" autoComplete="off" data-projects-find />
            {found?.empty && <p className="px-2 pt-2 text-meta text-faint" role="status">{t('Nothing matches.')}</p>}
          </div>
          {/* Until the projects are read, the skeleton (motion-polish D2). */}
          {!loaded && <Skeleton shape="row" count={5} label={t('Loading the list…')} />}
          {loaded && projects.length > 0 && shape === 'timeline' && <ProjectsTimeline rows={rows} projects={projects} memberships={memberMap} today={today} zone={zone} />}
          {loaded && projects.length > 0 && shape === 'table' && <ProjectsTable rows={rows} summaries={summaries} memberships={memberMap} dimmed={dimmed}
            folded={folded} foldable={!found} onFold={fold} sort={sort} onSort={onSort} today={today} now={now}
            canMove={(n) => !sort && canEditProject(roleOf(n.id, memberMap))} edges={(n) => siblingEdges(tree, n)}
            tick={activeBulk.tickOf} onSelectKey={activeBulk.onKey}
            onAddSub={setSubOf} canAdd={(n) => canEditProject(roleOf(n.id, memberMap))} />}
          {loaded && projects.length === 0 && (
            <EmptyState icon="folder" title={t('No projects yet')}
              body={t('Projects hold tasks; labels describe them. Create a project to group work in the sidebar.')}
              control={<Button size="sm" variant="primary" icon="plus" onClick={() => setCreating(true)}>{t('New project')}</Button>} />
          )}
        </> : <div data-archived-tab><ArchivedProjectsSection bare tick={archivedBulk.tickOf} onSelectKey={archivedBulk.onKey} /></div>}
      </ProjectTabs>
      {(tab === 'archived' || shape === 'table') && bulk.bar}
      {subOf && (
        <NamePrompt title={t('New sub-project of {name}', { name: subOf.name })} label={t('Project name')} confirm={t('Create')} onCancel={() => setSubOf(null)}
          onSubmit={async (name) => {
            // The page stays, with the parent unfolded to show it, so several can be added in a row.
            await createProject({ name, parent_id: subOf.id })
            // A search would hide the new row, and a folded ancestor would once the search clears.
            setQuery('')
            unfoldTo(subOf.id)
            setSubOf(null)
          }} />
      )}
      {creating && (
        <NamePrompt title={t('New project')} label={t('Project name')} confirm={t('Create')} onCancel={() => setCreating(false)}
          onSubmit={async (name) => {
            const id = await createProject({ name })
            setCreating(false)
            navigate({ view: 'project', id })
          }} />
      )}
    </PageBody>
  )
}

/** Active and Archived as tabs while there are archived projects; without any, the active list alone (header-diet). */
function ProjectTabs({ archived, children, ...props }: ComponentProps<typeof Tabs> & { archived: number }) {
  if (archived === 0 && props.value === 'active') return <>{children}</>
  return <Tabs {...props}>{children}</Tabs>
}
