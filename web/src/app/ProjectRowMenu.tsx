// A project row's menu in the sidebar, the Favourites group and the All projects page
// (sidebar-favourites D3). In the sidebar (the tree and Favourites) it is the project
// header's whole menu (sidebar-project-menu, useProjectMenu), led by Share project, with
// Move up and Move down for the row in their place of every object menu (menus-one-order);
// on the All projects page it keeps "Pin to sidebar", the moves and the project's flow.
// The pin is the user's own preference (never a project op); the moves reorder the
// favourites when the menu is opened from the Favourites group, else the project among
// its siblings, which only its owner or an admin may do.
import { useState } from 'react'
import { favouriteEdges, moveFavourite, setFavourite } from '../lib/favourites'
import { moveProjectBy } from '../lib/move'
import type { Project } from '../lib/types'
import { t } from '../lib/i18n'
import { ActionMenu } from '../ui'
import { pinItem } from './menus/pinItem'
import { useFavourites, useIsFavourite } from './useFavourites'
import { projectFlowItem } from './menus/flowMenu'
import { maintenanceItem } from './menus/reviewMenu'
import { useMethodMode } from '../lib/method/mode'
import { useMembership } from '../lib/localData'
import { canEditProject } from '../lib/sharing'
import { NamePrompt } from './NamePrompt'
import { renameProject } from './menus/projectAppearance'
import { useProjectMenu } from './menus/useProjectMenu'
import { useCurrentUserId } from '../lib/sharing'
import { moveItems, objectMenu } from './menus/objectMenu'

/** The row's place and its moves: among the favourites in that group, else among its siblings. */
function useRowMoves(project: Project, within: 'favourites' | undefined, edges: { first: boolean; last: boolean } | undefined, movable: boolean, keys = false) {
  const favourites = useFavourites()
  const inFavourites = within === 'favourites'
  const place = inFavourites ? favouriteEdges(favourites, 'project', project.id) : edges ?? { first: true, last: true }
  const move = inFavourites ? (d: -1 | 1) => moveFavourite('project', project.id, d) : movable ? (d: -1 | 1) => moveProjectBy(project.id, d) : undefined
  return moveItems(move, place, { keys })
}

/** The sidebar's menu: the project header's, built only while it is open, with the row's moves. */
function SidebarProjectMenu({ project, within, edges, movable, onRename, onAddSub, className }: {
  project: Project; within?: 'favourites'; edges?: { first: boolean; last: boolean }; movable: boolean; onRename?: () => void; onAddSub?: () => void; className: string
}) {
  const [open, setOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const userId = useCurrentUserId() ?? undefined
  const moves = useRowMoves(project, within, edges, movable, true)
  const menu = useProjectMenu(project, { userId, rename: onRename ?? (() => setRenaming(true)), active: open, moves })
  return (
    <>
      <ActionMenu label={t('Menu for project {name}', { name: project.name })} title={project.name}
        // Add sub-project: the row's hover "+" on touch and from the keyboard (sidebar-add-subproject).
        groups={[{ items: [...(onAddSub ? [{ kind: 'action' as const, id: 'add-sub', label: t('Add sub-project'), icon: 'plus' as const, onSelect: onAddSub }] : []), menu.shareItem] }, ...menu.groups]}
        width="sm:w-72" open={open} onOpenChange={setOpen}
        triggerClassName={`touch-target rounded-control px-1.5 py-0.5 text-faint hover:bg-sunken dark:hover:bg-raised ${className}`} />
      {menu.dialogs}
      {renaming && menu.editable &&
        <NamePrompt title={t('Rename project')} label={t('Project name')} initial={project.name}
          onSubmit={async (name) => { await renameProject(project, name); setRenaming(false) }} onCancel={() => setRenaming(false)} />}
    </>
  )
}

export function ProjectRowMenu({ project, within, edges, movable = false, appearance = false, onRename, onAddSub, className = '' }: {
  project: Project
  within?: 'favourites'
  /** Its place among its siblings (outside the Favourites group). */
  edges?: { first: boolean; last: boolean }
  /** Whether this user may reorder the project (project-sharing roles). */
  movable?: boolean
  /** The sidebar also offers project metadata editing. */
  appearance?: boolean
  /** The Projects tree edits the row directly. Favourites opens the name dialog. */
  onRename?: () => void
  /** Adds a sub-project under the row: the sidebar's Projects tree (sidebar-add-subproject) and All projects (projects-add-subproject). */
  onAddSub?: () => void
  className?: string
}) {
  if (appearance) return <SidebarProjectMenu project={project} within={within} edges={edges} movable={movable} onRename={onRename} onAddSub={onAddSub} className={className} />
  return <PageProjectMenu project={project} within={within} edges={edges} movable={movable} onAddSub={onAddSub} className={className} />
}

/** The All projects page's menu: Pin to sidebar, the moves, the flow and maintenance. */
function PageProjectMenu({ project, within, edges, movable, onAddSub, className }: {
  project: Project; within?: 'favourites'; edges?: { first: boolean; last: boolean }; movable: boolean; onAddSub?: () => void; className: string
}) {
  const pinned = useIsFavourite('project', project.id)
  const moves = useRowMoves(project, within, edges, movable)
  // "Flow…" (project-flow-modes D7) for the owner and admins; under Simple lists only once a flow is set.
  const membership = useMembership(project.id)
  const mode = useMethodMode()
  const canEdit = membership !== undefined && canEditProject(membership?.role ?? 'owner')
  const flow = projectFlowItem(project, { mode, canEdit })
  // "Put in maintenance" / "End maintenance" (project-review-cadence D6), under the same rule.
  const maintenance = maintenanceItem(project, { mode, canEdit })
  const extra = [flow, maintenance].filter((i) => i !== null)
  // Add sub-project first, as in the sidebar: the row's + on touch and from the keyboard (projects-add-subproject).
  const addSub = onAddSub ? [{ kind: 'action' as const, id: 'add-sub', label: t('Add sub-project'), icon: 'plus' as const, onSelect: onAddSub }] : []
  const groups = objectMenu({ head: [...addSub, pinItem(pinned, () => setFavourite('project', project.id, !pinned))], moves, groups: [{ items: extra }].filter((g) => g.items.length > 0) })
  return (
    <ActionMenu label={t('Menu for project {name}', { name: project.name })} title={project.name} groups={groups}
      triggerClassName={`touch-target rounded-control px-1.5 py-0.5 text-faint hover:bg-sunken dark:hover:bg-raised ${className}`} />
  )
}
