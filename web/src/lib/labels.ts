// Labels: a cross-project vocabulary. Tasks reference labels by id in their
// `labels` array, so rename and recolour are one op each and never touch tasks.
// The array itself is a whole-value LWW register (see docs/sync.md, "Task labels"),
// which is why every write here reads the current array in the same transaction.
import { db, getMeta, setMeta } from './db'
import { getDeviceId, mutate, mutateMany, mutationTables, type Change } from './ops'
import { compareByPosition, planMove, planStep, type Placement, type PositionChange } from './ordering'
import type { Label, Task } from './types'
import { HUES } from '../ui/tokens/palette'
import { t } from './i18n'
import { uuid } from './ids'
import { ownIn, Partition, readWorkspaceState, workspaceFields, type WorkspaceState } from './workspaces'
import { buildTree, isDescendant, type Tree } from './tree'

// The canonical hexes of the design-system palette (src/ui/tokens/palette.ts). The
// original nine keep their order so older clients and stored colours stay valid;
// lime, cyan and indigo were appended by design-language.
// LABEL_PALETTE is an alias of the palette's canonical solid hexes (labels-and-menus 4.3).
export const LABEL_PALETTE: readonly string[] = HUES.map((h) => h.hex)

/** Thrown by createLabel when a non-deleted label with the same name (ignoring case) exists. */
export class LabelExistsError extends Error {
  constructor(public existing: Label) {
    super(t('A label named "{name}" already exists', { name: existing.name }))
  }
}

export function labelKey(name: string): string {
  return name.trim().toLocaleLowerCase()
}

/** Non-deleted labels in sidebar order: the shared order rule (position, then id), total on every device. */
export function activeLabels(labels: Label[]): Label[] {
  return labels.filter((l) => !l.deleted_at).sort(compareByPosition)
}

export async function findLabelByName(name: string): Promise<Label | undefined> {
  const key = labelKey(name)
  if (!key) return undefined
  // Names are unique within a workspace (OpenSpec change workspaces, design D7).
  const here = ownIn(await readWorkspaceState(), await db.labels.filter((l) => !l.deleted_at && labelKey(l.name) === key).toArray())
  return here[0]
}

/** Create a label; names are unique per device ignoring case. Returns the new id. */
export async function createLabel(input: { name: string; color?: string }): Promise<string> {
  const name = input.name.trim()
  if (!name) throw new Error(t('Label name must not be empty'))
  const existing = await findLabelByName(name)
  if (existing) throw new LabelExistsError(existing)
  const id = uuid()
  const now = Date.now()
  const used = new Set((await db.labels.filter((l) => !l.deleted_at).toArray()).map((l) => l.color))
  const color = input.color ?? LABEL_PALETTE.find((c) => !used.has(c)) ?? LABEL_PALETTE[now % LABEL_PALETTE.length]
  await mutate('label', id, { name, color, position: now, created_at: now, deleted_at: null, ...(await workspaceFields()) })
  return id
}

/** Rename or recolour: one op per changed field, no task is written. */
export async function updateLabel(id: string, patch: Partial<Pick<Label, 'name' | 'color' | 'icon' | 'position'>>): Promise<void> {
  if (patch.name !== undefined) {
    patch = { ...patch, name: patch.name.trim() }
    if (!patch.name) throw new Error(t('Label name must not be empty'))
    const other = await findLabelByName(patch.name)
    if (other && other.id !== id) throw new LabelExistsError(other)
  }
  await mutate('label', id, patch)
}

// ---- the label tree (OpenSpec change nested-labels, design D1) ----

/**
 * The forest of live labels, siblings in sidebar order. Derived, never written: a parent
 * that is deleted, unknown or outside `labels` makes its child a root, and a cycle from
 * concurrent moves is broken at the label whose parent was set last (lib/tree).
 */
export function labelTree(labels: readonly Label[], wsOf?: WorkspaceOf): Tree<Label> {
  const live = activeLabels([...labels])
  if (!wsOf) return buildTree(live)
  // A parent in another workspace is no parent: the label shows at its own workspace's top level.
  const byId = new Map(live.map((l) => [l.id, l]))
  return buildTree(live, { parentId: (l) => {
    const parent = l.parent_id ? byId.get(l.parent_id) : undefined
    return parent && wsOf(parent.workspace_id) !== wsOf(l.workspace_id) ? null : l.parent_id
  } })
}

/** The workspace a stored workspace_id means: null, unknown and the default's own id read alike. */
export type WorkspaceOf = (workspaceId: string | null | undefined) => string

export function labelWorkspaceOf(state: WorkspaceState): WorkspaceOf {
  const p = new Partition(state.defaultId, state.list.map((w) => w.id))
  return (id) => p.own(id)
}

/**
 * Whether `id` may go under `parentId` (null: the top level): never under itself or one of
 * its sublabels, nor, with `wsOf`, under a label of another workspace.
 */
export function canNestLabel(id: string, parentId: string | null, labels: readonly Label[], wsOf?: WorkspaceOf): boolean {
  if (parentId === null) return true
  const live = labels.filter((l) => !l.deleted_at)
  const parent = live.find((l) => l.id === parentId)
  if (!parent) return false
  const self = live.find((l) => l.id === id)
  if (wsOf && self && wsOf(self.workspace_id) !== wsOf(parent.workspace_id)) return false
  return !isDescendant(parentId, id, live)
}

/** The current workspace's live labels and their tree: what the sidebar shows and a move reads. */
async function labelContext(): Promise<{ live: Label[]; tree: Tree<Label>; wsOf: WorkspaceOf }> {
  const state = await readWorkspaceState()
  const live = activeLabels(ownIn(state, await db.labels.toArray()))
  const wsOf = labelWorkspaceOf(state)
  return { live, tree: labelTree(live, wsOf), wsOf }
}

const siblingsOf = (tree: Tree<Label>, parent: string | null): Label[] =>
  (parent === null ? tree.roots : tree.nodes.get(parent)?.children ?? []).map((n) => n.item)

async function writePositions(plan: PositionChange[] | null, extra?: { id: string; patch: Partial<Label> }): Promise<void> {
  const changes: Change[] = (plan ?? []).map((c) => ({ entity: 'label' as const, entityId: c.id, patch: { position: c.position } }))
  if (extra) {
    const own = changes.find((c) => c.entityId === extra.id)
    if (own) own.patch = { ...own.patch, ...extra.patch }
    else changes.push({ entity: 'label', entityId: extra.id, patch: extra.patch })
  }
  if (changes.length === 0) return
  await mutateMany(changes)
}

/**
 * Move a label one step up (-1) or down (+1) among its siblings, or to the top or bottom
 * of them, on the shared ordering helpers (labels-and-menus D4): an ordinary step is one
 * op; neighbours are renumbered only when their positions leave no gap.
 */
export async function reorderLabel(id: string, step: -1 | 1 | 'top' | 'bottom'): Promise<void> {
  const { tree } = await labelContext()
  const node = tree.nodes.get(id)
  if (!node) return
  await writePositions(planStep(siblingsOf(tree, node.parent), id, step))
}

/**
 * Put a label at a placement among the siblings of `parentId` (drag and drop: { before | after: id },
 * 'top', 'bottom'), in one batch with its new parent when it changes. `parentId` undefined keeps
 * the label's parent. Refused (false) for a parent that is the label itself or one of its sublabels.
 */
export async function moveLabelTo(id: string, placement: Placement, parentId?: string | null): Promise<boolean> {
  const { live, tree, wsOf } = await labelContext()
  const node = tree.nodes.get(id)
  if (!node) return false
  const parent = parentId === undefined ? node.parent : parentId
  const reparent = parent !== node.parent || (parent === null && (node.item.parent_id ?? null) !== null)
  if (reparent && !canNestLabel(id, parent, live, wsOf)) return false
  const plan = planMove(siblingsOf(tree, parent), id, placement)
  if (plan === null) return false
  await writePositions(plan, reparent ? { id, patch: { parent_id: parent } } : undefined)
  return true
}

/** Make `id` the last sublabel of `parentId`, or a top-level label (null). */
export function nestLabel(id: string, parentId: string | null): Promise<boolean> {
  return moveLabelTo(id, 'bottom', parentId)
}

/** Non-deleted tasks carrying the label: the same set deleteLabel and mergeLabels rewrite. */
export async function labelUsage(id: string): Promise<number> {
  return (await tasksCarrying(id)).length
}

/**
 * Rewrite one task's label array from its current value, inside a single transaction
 * with the write, so sequential edits on this device never lose a label.
 */
async function rewriteTaskLabels(taskId: string, fn: (current: string[]) => string[]): Promise<boolean> {
  await getDeviceId()
  return db.transaction('rw', mutationTables(), async () => {
    const task = await db.tasks.get(taskId)
    if (!task || task.deleted_at) return false
    const next = fn(task.labels)
    if (next.length === task.labels.length && next.every((v, i) => v === task.labels[i])) return false
    await mutate('task', taskId, { labels: next })
    return true
  })
}

export function addLabel(taskId: string, labelId: string): Promise<boolean> {
  return rewriteTaskLabels(taskId, (cur) => (cur.includes(labelId) ? cur : [...cur, labelId]))
}

export function removeLabel(taskId: string, labelId: string): Promise<boolean> {
  return rewriteTaskLabels(taskId, (cur) => cur.filter((id) => id !== labelId))
}

export async function toggleLabel(taskId: string, labelId: string): Promise<void> {
  const task = await db.tasks.get(taskId)
  if (!task) return
  await (task.labels.includes(labelId) ? removeLabel(taskId, labelId) : addLabel(taskId, labelId))
}

async function tasksCarrying(labelId: string): Promise<Task[]> {
  return db.tasks.filter((task) => !task.deleted_at && task.labels.includes(labelId)).toArray()
}

/** Tombstone the label, drop its id from every non-deleted task (one op per task) and move its sublabels up one level, in one batch, so Undo takes it back as one step (undo-coverage, nested-labels D4). */
export function planDeleteLabel(id: string, now = Date.now()): Promise<Change[]> {
  return relabel(id, now)
}

/** Rewrite every carrier of `sourceId` to carry `targetId` (de-duplicated), then delete the source, in one batch; none when the two are one label. */
export async function planMergeLabels(sourceId: string, targetId: string, now = Date.now()): Promise<Change[]> {
  if (sourceId === targetId) return []
  const [source, target] = await db.labels.bulkGet([sourceId, targetId])
  if (!source || source.deleted_at || !target || target.deleted_at) return []
  const wsOf = labelWorkspaceOf(await readWorkspaceState())
  if (wsOf(source.workspace_id) !== wsOf(target.workspace_id)) return []
  return relabel(sourceId, now, targetId)
}

async function relabel(labelId: string, now: number, targetId?: string): Promise<Change[]> {
  function rewrite(labels: string[]): string[] {
    if (targetId === undefined) return labels.filter((id) => id !== labelId)
    return [...new Set(labels.map((id) => id === labelId ? targetId : id))]
  }

  const changes: Change[] = []
  for (const task of await tasksCarrying(labelId)) {
    changes.push({ entity: 'task', entityId: task.id, patch: { labels: rewrite(task.labels) } })
  }
  // Plain deletion keeps measure assignments so restoring the label restores its category.
  if (targetId !== undefined) {
    for (const measure of await db.measures.toArray()) {
      if (measure.deleted_at || !measure.labels?.includes(labelId)) continue
      changes.push({ entity: 'measure', entityId: measure.id, patch: { labels: rewrite(measure.labels) } })
    }
  }
  changes.push(...(await reparentChildren(labelId, targetId)))
  changes.push({ entity: 'label', entityId: labelId, patch: { deleted_at: now } })
  return changes
}

/**
 * The sublabels of a label that goes away (nested-labels D4): deleted, each moves up one
 * level, to the label's parent; merged, each moves under the target, or to the label's
 * parent when its own subtree holds the target (which would make a cycle). Never deleted.
 */
async function reparentChildren(labelId: string, targetId?: string): Promise<Change[]> {
  const all = await db.labels.toArray()
  const live = all.filter((l) => !l.deleted_at)
  const gone = all.find((l) => l.id === labelId)
  const up = gone?.parent_id ?? null
  const changes: Change[] = []
  for (const child of live) {
    if (child.parent_id !== labelId || child.id === labelId) continue
    const to = targetId !== undefined && !isDescendant(targetId, child.id, live) ? targetId : up
    changes.push({ entity: 'label', entityId: child.id, patch: { parent_id: to } })
  }
  return changes
}

/** How many sublabels deleting the label moves up one level. */
export async function subLabelCount(id: string): Promise<number> {
  return (await db.labels.filter((l) => !l.deleted_at && l.parent_id === id && l.id !== id).toArray()).length
}

// ---- per-device fold state of the label tree (local `meta`, never synced; nested-labels D2) ----

export const COLLAPSED_LABELS_KEY = 'collapsedLabels'

/** The labels folded on this device; a new device shows every label unfolded. */
export async function readCollapsedLabels(): Promise<Set<string>> {
  return new Set(await getMeta<string[]>(COLLAPSED_LABELS_KEY, []))
}

/** Fold or unfold one label on this device; `force` sets the state instead of toggling. */
export async function toggleCollapsedLabel(id: string, force?: boolean): Promise<void> {
  const set = await readCollapsedLabels()
  const want = force ?? !set.has(id)
  if (want === set.has(id)) return
  if (want) set.add(id)
  else set.delete(id)
  await setMeta(COLLAPSED_LABELS_KEY, [...set])
}

// ---- display helpers (pure) ----

/** Resolve ids to labels, hiding unknown (not yet received) and deleted ones. Order follows the array. */
export function resolveLabels(ids: string[], byId: Map<string, Label>): Label[] {
  const out: Label[] = []
  for (const id of ids) {
    const l = byId.get(id)
    if (l && !l.deleted_at) out.push(l)
  }
  return out
}

/** Ids of non-deleted labels whose name (ignoring case) is shared with another one. */
export function duplicateLabelIds(labels: Label[]): Set<string> {
  const byKey = new Map<string, string[]>()
  for (const l of labels) {
    if (l.deleted_at) continue
    const k = labelKey(l.name)
    byKey.set(k, [...(byKey.get(k) ?? []), l.id])
  }
  const out = new Set<string>()
  for (const ids of byKey.values()) if (ids.length > 1) ids.forEach((id) => out.add(id))
  return out
}

