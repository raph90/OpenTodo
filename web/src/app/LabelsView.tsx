// Labels: the overview (`g l`), the sidebar rows, the label menu and the edit panel
// (OpenSpec change labels-and-menus, group 5). Every write goes through lib/labels,
// so it works offline and converges like any other edit.
import { type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import { useCollapsedLabels, useLabels, useLabelWorkspaceOf, useProjects } from '../lib/localData'
import { beginDrag } from '../lib/dnd'
import {
  LabelExistsError, createLabel, type WorkspaceOf, duplicateLabelIds, labelKey, labelTree, labelUsage,
  moveLabelTo, nestLabel, reorderLabel, subLabelCount, toggleCollapsedLabel, updateLabel,
} from '../lib/labels'
import { flattenTree, type Tree } from '../lib/tree'
import { inlineKey } from '../lib/direction'
import { dragFeedback, dropTarget, dropZone, type DropZone } from './listDrop'
import { prefersReducedMotion } from './motion'
import { deleteLabelUndoable, mergeLabelsUndoable } from '../lib/undoActions'
import { withUndoToast } from './undoable'
import { useOpenTasks } from '../lib/liveTasks'
import { labelCounts, patchLabelCounts } from '../lib/sidebarCounts'
import { Derived } from '../lib/taskDelta'
import type { Label } from '../lib/types'
import { Badge, ReadAs, ActionMenu, type ActionGroup, type ActionItem, type ConfirmSpec } from '../ui'
import { Icon } from '../ui'
import { hueFor } from '../ui'
import { ProjectMark } from './ProjectMark'
import { useRowMenuShortcut } from './menus/useRowMenuShortcut'
import { navigate, type Route } from './router'
import { t } from '../lib/i18n'
import { act } from './actionError'
import { taskDrop } from './taskDrop'
import { favouriteEdges, moveFavourite, setFavourite } from '../lib/favourites'
import { useFavourites, useIsFavourite } from './useFavourites'
import { NamePrompt } from './NamePrompt'
import { SidebarAppearance } from './sidebarAppearanceLazy'
import { pinItem } from './menus/pinItem'
import { MAX_INDENT } from './TaskRow'
import { appearanceItem, moveItems, objectMenu, renameItem } from './menus/objectMenu'
import { printItems } from './menus/printItem'
import { messageOf } from '../lib/errorText'
import { composing } from '../lib/composeKey'


/** Labels in sidebar order with per-label open counts (same project filter as the views). */
export function useLabelData() {
  const labels = useLabels()
  // Same rule as TaskListView: tasks of archived projects and of trashed projects are
  // hidden. The tasks come from the shared snapshot (large-list-performance D2).
  const projects = useProjects()
  const openTasks = useOpenTasks()
  // Worked out from the rows each write changed (incremental-list-updates D2).
  const archived = useMemo(() => new Set(projects.filter((p) => p.archived).map((p) => p.id)), [projects])
  const countsOf = useRef(new Derived<Map<string, number>, [ReadonlySet<string>]>(labelCounts, patchLabelCounts)).current
  const counts = countsOf.get(openTasks, archived)
  return { labels, counts, duplicates: duplicateLabelIds(labels) }
}

/** Inline "new label" form shared by the sidebar and the overview. */
export function NewLabelForm({ onDone, appearance = false, className = '' }: { onDone: () => void; appearance?: boolean; className?: string }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState<string>()
  const [choosingColor, setChoosingColor] = useState(false)
  const [error, setError] = useState<{ message: string; id?: string } | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return onDone()
    try {
      const id = await createLabel({ name, color })
      setName('')
      onDone()
      navigate({ view: 'label', id })
    } catch (err) {
      setError(err instanceof LabelExistsError ? { message: err.message, id: err.existing.id } : { message: messageOf(err) })
    }
  }
  return (
    <form onSubmit={(e) => void submit(e)} className={className}>
      <div className={appearance ? 'flex items-center gap-1' : undefined} onKeyDown={(e) => !composing(e) && e.key === 'Escape' && !e.defaultPrevented && onDone()}>
        {appearance && <SidebarAppearance color={color} onColor={setColor} onOpenChange={setChoosingColor} />}
        <input className="ui-input min-w-0 flex-1" autoFocus placeholder={t('Label name')} aria-label={t('New label name')} value={name}
          onChange={(e) => { setName(e.target.value); setError(null) }}
          onBlur={(e) => { if (!name && !choosingColor && !e.currentTarget.form?.contains(e.relatedTarget)) onDone() }} />
      </div>
      {error && (
        <p className="mt-1 text-meta text-danger">
          {error.message}{error.id && <>. <button type="button" className="underline" onMouseDown={(e) => e.preventDefault()} onClick={() => navigate({ view: 'label', id: error.id! })}>{t('Open it')}</button></>}
        </p>
      )}
    </form>
  )
}

/** The confirmation for merging `source` into `target`, naming both and the tasks that change. */
export function mergeConfirm(source: Label, target: Label): ConfirmSpec {
  return {
    title: t('Merge “{source}” into “{target}”?', { source: source.name, target: target.name }),
    body: async () => {
      const n = await labelUsage(source.id)
      return t('{n, plural, one {# task carrying “{source}” will carry “{target}” instead, and “{source}” is deleted on all your devices.} other {# tasks carrying “{source}” will carry “{target}” instead, and “{source}” is deleted on all your devices.}}', { n, source: source.name, target: target.name })
    },
    confirmLabel: t('Merge'),
    onConfirm: async () => {
      await withUndoToast(mergeLabelsUndoable(source.id, target.id, target.name))
      navigate({ view: 'label', id: target.id })
    },
  }
}

/** The delete confirmation, with the number of tasks that lose the label. */
export function deleteConfirm(label: Label): ConfirmSpec {
  return {
    title: t('Delete label “{name}”?', { name: label.name }),
    body: async () => {
      const [n, subs] = await Promise.all([labelUsage(label.id), subLabelCount(label.id)])
      const tasks = n ? t('{n, plural, one {It is removed from # task. The tasks themselves stay.} other {It is removed from # tasks. The tasks themselves stay.}}', { n }) : t('No task carries it.')
      return subs ? `${tasks} ${t('{n, plural, one {Its sublabel moves up one level.} other {Its # sublabels move up one level.}}', { n: subs })}` : tasks
    },
    confirmLabel: t('Delete label'),
    onConfirm: () => withUndoToast(deleteLabelUndoable(label.id)),
  }
}

/** What the duplicate badge means and what to do about it: the badge's tooltip, and the Merge into item's line where a tap reads it. */
const duplicateNote = () => t('Another label has this name. Merge them from the menu or the banner on the labels page.')

/**
 * The label menu as data (labels-and-menus 5.1). `pin` adds the checkable "Pin to sidebar"
 * (sidebar-favourites D3); `edges` replaces the label order for Move up and Move down when
 * the menu is opened from the Favourites group.
 */
export function labelMenuGroups(label: Label, labels: Label[], a: { rename: () => void; move: (to: -1 | 1) => unknown; pin?: { checked: boolean; toggle: () => unknown }; duplicate?: boolean; /** The page's own items (Print…), before Delete. */ more?: ActionItem[]; /** The keys the row the menu belongs to answers (F2 on a label's row, Alt+↑/↓ there and in Favourites). */ keys?: { rename?: boolean; move?: boolean }; /** The labels' workspaces: Move to offers only the label's own. */ wsOf?: WorkspaceOf }, edges?: { first: boolean; last: boolean }): ActionGroup[] {
  const others = labels.filter((l) => l.id !== label.id && !l.deleted_at &&
    (!a.wsOf || a.wsOf(l.workspace_id) === a.wsOf(label.workspace_id)))
  // Move up and Move down step among the label's siblings (nested-labels D2).
  const own = edges ?? siblingEdges(labelTree(labels, a.wsOf), label.id)
  const first = own.first
  const last = own.last
  // Move to (nested-labels D2): the keyboard way to nest; never under itself or one of its sublabels.
  const targets: MoveTarget[] = [{ id: '', name: t('Top level'), path: [] }, ...moveTargets(label, labels, a.wsOf)]
  const moveTo: ActionItem = { kind: 'picker', id: 'move-to', label: t('Move to'), icon: 'folder-input', picker: {
    title: t('Move to'), placeholder: t('Find a label…'), source: targets, getKey: (x: MoveTarget) => x.id || TOP, getLabel: (x: MoveTarget) => x.name, getPath: (x: MoveTarget) => x.path,
    selected: [label.parent_id ?? TOP], rankContext: 'label-move',
    onPick: (x: MoveTarget) => { act(nestLabel(label.id, x.id || null)) },
  } }
  // Merging asks first and names its impact, but it is not a deletion: the normal colour.
  const merge: ActionItem[] = others.length ? [{ kind: 'picker', id: 'merge', label: t('Merge into'), icon: 'merge', description: a.duplicate ? duplicateNote() : undefined, picker: {
    title: t('Merge into'), placeholder: t('Find a label…'), source: others, getKey: (l: Label) => l.id, getLabel: (l: Label) => l.name,
    rankContext: 'label-merge', renderLeading: (l: Label) => <ProjectMark project={l} />,
    onPick: (target: Label) => mergeConfirm(label, target),
  } }] : []
  return objectMenu({
    // A label always has a colour; its icon is optional (menus-one-order, label-icons).
    head: [renameItem(a.rename, { key: a.keys?.rename }), appearanceItem({
      colour: { value: label.color, pick: (hex) => { if (hex) act(updateLabel(label.id, { color: hex })) } },
      icon: { value: label.icon, noneMark: <LabelDot color={label.color} />, pick: (icon) => act(updateLabel(label.id, { icon })) },
    }), ...(a.pin ? [pinItem(a.pin.checked, a.pin.toggle)] : [])],
    moves: [...moveItems(a.move, { first, last }, { keys: a.keys?.move }), moveTo],
    groups: [{ items: a.more ?? [] }],
    end: [...merge, { kind: 'confirm', id: 'delete', label: t('Delete label'), icon: 'trash-2', tone: 'danger', confirm: deleteConfirm(label) }],
  })
}

const TOP = '__top__'

/** A "Move to" target of a label's menu: another label with its path, or the top level (id ''). */
interface MoveTarget { id: string; name: string; path: string[] }

/** The labels a label may move under, in sidebar order with their paths: not itself, not one of its sublabels. */
export function moveTargets(label: Label, labels: Label[], wsOf?: WorkspaceOf): MoveTarget[] {
  // One pass over the tree: the label's own subtree once, each path from its parent's; with
  // `wsOf`, only the labels of its own workspace (All workspaces lists several).
  const tree = labelTree(labels, wsOf)
  const self = tree.nodes.get(label.id)
  const own = new Set(self ? flattenTree([self]).map((n) => n.id) : [label.id])
  const paths = new Map<string, string[]>()
  const out: MoveTarget[] = []
  for (const n of flattenTree(tree.roots)) {
    const parent = n.parent ? tree.nodes.get(n.parent) : undefined
    const path = parent ? [...(paths.get(parent.id) ?? []), parent.item.name] : []
    paths.set(n.id, path)
    if (!own.has(n.id) && (!wsOf || wsOf(n.item.workspace_id) === wsOf(label.workspace_id))) out.push({ id: n.id, name: n.item.name, path })
  }
  return out
}

/** A label's place among its siblings: whether Move up and Move down apply. */
function siblingEdges(tree: Tree<Label>, id: string): { first: boolean; last: boolean } {
  const n = tree.nodes.get(id)
  const peers = n?.parent ? tree.nodes.get(n.parent)?.children ?? [] : tree.roots
  const i = peers.findIndex((x) => x.id === id)
  return { first: i <= 0, last: i < 0 || i === peers.length - 1 }
}


/** One row of the label tree as the sidebar and the overview draw it. */
export interface LabelTreeRow { label: Label; depth: number; hasChildren: boolean; folded: boolean }

/**
 * The label tree as rows (nested-labels D2): depth first, a folded label's sublabels left out;
 * `flat` (the sidebar's find) lists the labels given as they are. `nested` while any label has
 * a sublabel: every row then keeps the fold arrow's slot, so the names line up.
 */
export function useLabelTree(labels: Label[], flat?: Label[]) {
  const collapsed = useCollapsedLabels()
  const wsOf = useLabelWorkspaceOf()
  const tree = useMemo(() => labelTree(labels, wsOf), [labels, wsOf])
  const rows = useMemo<LabelTreeRow[]>(() => flat
    ? flat.map((label) => ({ label, depth: 0, hasChildren: false, folded: false }))
    : flattenTree(tree.roots, (id) => collapsed.has(id)).map((n) => ({ label: n.item, depth: n.depth, hasChildren: n.children.length > 0, folded: collapsed.has(n.id) })), [flat, tree, collapsed])
  const nested = !flat && tree.roots.some((n) => n.children.length > 0)
  return { tree, rows, nested, collapsed }
}

/** Where a dragged label would land relative to a row: before or after it, or inside it as a sublabel. */
export type LabelDrop = { id: string; zone: DropZone } | null

/** The drop for a pointer at `y` over a row spanning [top, top + height]: the quarters place before / after, the middle nests (nested-labels D2). */
export function labelDropAt(id: string, y: number, top: number, height: number): LabelDrop {
  return { id, zone: dropZone(y, top, height, true) }
}

/** Nudges the nearest scrollable ancestor while dragging near its top or bottom edge. */
function autoScroll(row: Element | null, y: number) {
  let el = row?.parentElement ?? null
  while (el && !(el.scrollHeight > el.clientHeight && /(auto|scroll)/.test(getComputedStyle(el).overflowY))) el = el.parentElement
  if (!el) return
  const r = el.getBoundingClientRect()
  if (y < r.top + 32) el.scrollBy(0, -12)
  else if (y > r.bottom - 32) el.scrollBy(0, 12)
}

/**
 * Where a drop puts the label: the middle of a row nests under it; above or below keeps
 * that row's level, even below an open parent, where the line is drawn.
 */
export function labelDropEntry(tree: Tree<Label>, drop: NonNullable<LabelDrop>) {
  const row = tree.nodes.get(drop.id)
  return row ? dropTarget({ id: row.id, parent: row.parent, expanded: false }, drop.zone) : null
}

/**
 * Pointer drag of label rows (labels-and-menus 5.4, nested-labels D2), handle-only: onto a
 * row's middle nests the label there, above or below a row puts it at that row's level.
 * The dragged label's own subtree takes no drop.
 */
export function useLabelDrag(tree: Tree<Label>) {
  const [drop, setDrop] = useState<LabelDrop>(null)
  const treeRef = useRef(tree)
  treeRef.current = tree
  function start(e: ReactPointerEvent, label: Label) {
    let current: LabelDrop = null
    const node = treeRef.current.nodes.get(label.id)
    const own = new Set(node ? flattenTree([node]).map((n) => n.id) : [label.id])
    beginDrag(e, {
      label: label.name,
      onMove: (target, x, y) => {
        const id = target?.startsWith('label:') ? target.slice('label:'.length) : null
        // The row under the pointer: the sidebar and the Labels page can both draw this label.
        const under = id ? document.elementFromPoint?.(x, y)?.closest('[data-label-row]') : null
        const row = under?.getAttribute('data-label-row') === id ? under : null
        autoScroll(row, y)
        const next = id && !own.has(id) && row ? labelDropAt(id, y, row.getBoundingClientRect().top, row.getBoundingClientRect().height) : null
        if (next?.id !== current?.id || next?.zone !== current?.zone) { current = next; setDrop(next) }
      },
      onDrop: () => {
        const entry = current && labelDropEntry(treeRef.current, current)
        if (!entry) return
        if (entry.parent_id) void toggleCollapsedLabel(entry.parent_id, false)
        act(moveLabelTo(label.id, entry.at, entry.parent_id))
      },
      onEnd: () => { current = null; setDrop(null) },
    })
  }
  return { drop, start }
}

/** Indentation per level of the label tree: the project tree's 16 px (ux-feedback-2 D6). */
const LABEL_INDENT_REM = 1

export function LabelRow({ label, labels, count, duplicate, route, drop, onDragStart, findActive = false, quiet = false, swap = false, onOpen, tree }: {
  label: Label
  labels: Label[]
  /** The row's place in the label tree (nested-labels D2); absent draws a flat row. */
  tree?: LabelTreeRow & { nested: boolean }
  count?: number
  duplicate: boolean
  route: Route
  drop?: LabelDrop
  onDragStart?: (e: ReactPointerEvent, label: Label) => void
  onOpen?: () => void
  /** The active match of the sidebar's find field (sidebar-groups). */
  findActive?: boolean
  /** The sidebar's row: the count is in the accessible name only (quiet-sidebar D2); the overview shows it. */
  quiet?: boolean
  /** Every sidebar count on (sidebar-polish D2): the count at rest, the menu in its place on hover or focus. */
  swap?: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(label.name)
  const [error, setError] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [announce, setAnnounce] = useState('')
  const feedback = dragFeedback(prefersReducedMotion())
  const row = useRef<HTMLDivElement>(null)
  const refocus = useRef(false)
  const active = route.view === 'label' && route.id === label.id
  // The place among its siblings, which a keyboard move changes (nested-labels D2).
  const wsOf = useLabelWorkspaceOf()
  const peers = useMemo(() => {
    const forest = labelTree(labels, wsOf)
    const parent = forest.nodes.get(label.id)?.parent ?? null
    return (parent ? forest.nodes.get(parent)?.children ?? [] : forest.roots).map((n) => n.id)
  }, [labels, label.id, wsOf])
  const index = peers.indexOf(label.id)

  // After a keyboard move the row re-renders in its new place: keep focus on it and announce where it went.
  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    row.current?.querySelector<HTMLButtonElement>('[data-label-open]')?.focus()
    setAnnounce(t('{name} moved to position {n} of {count}', { name: label.name, n: index + 1, count: peers.length }))
  }, [index, peers.length, label.name])

  async function save() {
    setEditing(false)
    const n = name.trim()
    if (!n || n === label.name) return setName(label.name)
    try {
      await updateLabel(label.id, { name: n })
    } catch (err) {
      setName(label.name)
      setError(messageOf(err))
    }
  }
  const startRename = () => { setName(label.name); setEditing(true) }
  const move = (to: -1 | 1 | 'top' | 'bottom') => { refocus.current = true; act(reorderLabel(label.id, to)) }
  const rowKeys = useRowMenuShortcut({ openMenu: () => setMenuOpen(true), rename: startRename, move })
  // Left folds an open parent, Right unfolds a folded one, as on the project tree.
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const key = inlineKey(e)
    if (tree?.hasChildren && !e.altKey && !e.metaKey && !e.ctrlKey && ((key === 'ArrowLeft' && !tree.folded) || (key === 'ArrowRight' && tree.folded))) {
      e.preventDefault()
      e.stopPropagation()
      void toggleCollapsedLabel(label.id, key === 'ArrowLeft')
      return
    }
    rowKeys(e)
  }
  const pinned = useIsFavourite('label', label.id)
  const groups = labelMenuGroups(label, labels, { rename: startRename, move, pin: { checked: pinned, toggle: () => setFavourite('label', label.id, !pinned) }, duplicate, keys: { rename: true, move: true }, wsOf })

  return (
    <div ref={row} data-label-row={label.id} data-menu-row data-drop-target={`label:${label.id}`} data-task-drop={taskDrop.label(label.id)} data-active={active || undefined} data-find-active={findActive || undefined}
      data-label-depth={tree?.depth || undefined} data-drag-id="label"
      // The row itself drags, as a project's does (nested-labels D2): no grip of its own beside the fold arrow.
      onPointerDown={onDragStart && !editing ? (e) => { if (!(e.target as Element).closest('button[aria-haspopup], input, [data-label-fold]')) onDragStart(e, label) } : undefined}
      className={`group relative rounded-control ${swap ? 'ui-swap-row ' : ''}data-drop-active:ring-2 data-drop-active:ring-accent ${active ? 'bg-selected-row' : 'hover:bg-hover'}${findActive ? ' ring-2 ring-focus' : ''}${drop?.id === label.id && drop.zone === 'inside' ? ` ${feedback.inside}` : ''}`}
      style={tree?.depth ? { paddingInlineStart: `${Math.min(tree.depth, MAX_INDENT) * LABEL_INDENT_REM}rem` } : undefined}>
      {drop?.id === label.id && drop.zone !== 'inside' && <span aria-hidden="true" data-drop-indicator={drop.zone} className={`${feedback.line} ${drop.zone === 'before' ? '-top-px' : '-bottom-px'}`}
        style={{ insetInlineStart: `${Math.min(tree?.depth ?? 0, MAX_INDENT) * LABEL_INDENT_REM + 0.25}rem` }} />}
      <div className="flex items-center gap-1 pe-1">
        {tree?.nested && (
          // The fold arrow's slot, kept on every row of a nested tree so the names line up.
          <span className="flex h-6 w-4 shrink-0 items-center justify-center pointer-coarse:w-9">
            {tree.hasChildren && (
              <button type="button" tabIndex={-1} aria-label={tree.folded ? t('Expand {name}', { name: label.name }) : t('Collapse {name}', { name: label.name })}
                onClick={() => void toggleCollapsedLabel(label.id)} data-label-fold={label.id}
                className="flex h-5 w-4 items-center justify-center rounded-chip text-meta text-faint hover:bg-sunken hover:text-muted dark:hover:bg-raised pointer-fine:-mx-1 pointer-fine:h-6 pointer-fine:w-6 pointer-coarse:-mx-1 pointer-coarse:-my-2.5 pointer-coarse:h-11 pointer-coarse:w-11">
                <Icon name="chevron-right" size="xs" className={`transition-transform duration-(--duration-ui) ${tree.folded ? '' : 'rotate-90'}`} />
              </button>
            )}
          </span>
        )}
        {editing ? (
          <input className="ui-input my-0.5 ms-1 py-0.5" autoFocus aria-label={t('Label name')} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => void save()}
            onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter') void save(); if (e.key === 'Escape') { e.stopPropagation(); setName(label.name); setEditing(false) } }} />
        ) : (
          // A parent says whether its sublabels show, since ← and → fold it from here.
          <button data-label-open aria-expanded={tree?.hasChildren ? !tree.folded : undefined} onClick={onOpen ?? (() => navigate({ view: 'label', id: label.id }))} onDoubleClick={startRename} onKeyDown={onKeyDown}
            className={`flex min-w-0 flex-1 items-center gap-2 px-1.5 py-1.5 text-start text-body ${active ? 'font-medium text-strong' : 'text-muted'}`}>
            <ProjectMark project={label} />
            <span className="flex-1 truncate">{label.name}</span>
            {duplicate && <Badge hue="yellow" title={duplicateNote()}>{t('duplicate')}</Badge>}
            {count && quiet ? <span className="sr-only" data-open-count={count}>{`, ${t('{n, plural, one {# open task} other {# open tasks}}', { n: count })}`}</span> : null}
            {count && !quiet ? <span className={`text-meta text-faint${swap ? ' ui-swap-count' : ''}`} data-open-count={count}><ReadAs label={t('{n, plural, one {# open task} other {# open tasks}}', { n: count })}>{count}</ReadAs></span> : null}
            {swap && !count ? <span className="ui-swap-count" aria-hidden="true" /> : null}
          </button>
        )}
        <ActionMenu label={t('Menu for label {name}', { name: label.name })} title={label.name} groups={groups} open={menuOpen} onOpenChange={setMenuOpen}
          triggerClassName={`${swap ? 'ui-swap-menu' : 'hover-reveal'} touch-target rounded-control px-1.5 py-0.5 text-faint hover:bg-sunken dark:hover:bg-raised`} />
      </div>
      {error && <p className="px-2 pb-1 text-meta text-danger">{error}</p>}
      <span role="status" aria-live="polite" className="sr-only">{announce}</span>
    </div>
  )
}

/**
 * A label's menu outside its row (sidebar-favourites): the label view header and the
 * Favourites group. Rename asks in a dialog;
 * from the Favourites group (`within`) Move up and Move down reorder the favourites.
 */
export function LabelMenu({ label, within, className = '', extra = [] }: { label: Label; within?: 'favourites'; className?: string; extra?: ActionGroup[] }) {
  const labels = useLabels()
  const favourites = useFavourites()
  const pinned = useIsFavourite('label', label.id)
  const [renaming, setRenaming] = useState(false)
  const inFavourites = within === 'favourites'
  const wsOf = useLabelWorkspaceOf()
  const groups = labelMenuGroups(label, labels, {
    wsOf,
    rename: () => setRenaming(true),
    move: (d) => (inFavourites ? moveFavourite('label', label.id, d) : reorderLabel(label.id, d)),
    pin: { checked: pinned, toggle: () => setFavourite('label', label.id, !pinned) },
    more: inFavourites ? [] : printItems(),
    keys: { move: inFavourites },
  }, inFavourites ? favouriteEdges(favourites, 'label', label.id) : undefined)
  return (
    <span className="inline-flex">
      {inFavourites ? (
        <ActionMenu label={t('Menu for label {name}', { name: label.name })} title={label.name} groups={groups}
          triggerClassName={`touch-target rounded-control px-1.5 py-0.5 text-faint hover:bg-sunken dark:hover:bg-raised ${className}`} />
      ) : (
        // The page header's menu (app-shell "Page template"), styled like the project header's.
        <ActionMenu label={t('Label menu')} title={label.name} groups={[...extra, ...groups]} trigger={<Icon name="ellipsis" size="md" />}
          triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target px-2 py-1.5" />
      )}
      {renaming && (
        <NamePrompt title={t('Rename label')} label={t('Label name')} initial={label.name} onCancel={() => setRenaming(false)}
          onSubmit={async (name) => { await updateLabel(label.id, { name }); setRenaming(false) }} />
      )}
    </span>
  )
}

/** The first pair of labels sharing a name, for the duplicate banner. */
export function duplicatePair(labels: Label[]): [Label, Label] | null {
  const seen = new Map<string, Label>()
  for (const l of labels) {
    const k = labelKey(l.name)
    const other = seen.get(k)
    if (other) return [other, l]
    seen.set(k, l)
  }
  return null
}

/** "No icon" in a label's icon picker: its colour dot. */
function LabelDot({ color }: { color: string }) {
  return <span data-hue={hueFor(color)} className="block size-2.5 rounded-full bg-hue-solid" />
}
