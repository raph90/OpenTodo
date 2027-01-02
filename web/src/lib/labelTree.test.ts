// Nested labels (OpenSpec change nested-labels, design D1, D4): the derived tree,
// moves that nest and un-nest, refused cycles, and deletion and merge that move
// sublabels instead of deleting them.
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import {
  addLabel, canNestLabel, createLabel, labelTree, labelWorkspaceOf, moveLabelTo, nestLabel, reorderLabel, subLabelCount,
} from './labels'
import { flattenTree } from './tree'
import { deleteLabelUndoable, mergeLabelsUndoable } from './undoActions'
import { undoBatch } from './undo'
import { createTask, resetDeviceId } from './ops'
import type { Label } from './types'
import type { WorkspaceState } from './workspaces'
import { labelMenuGroups, moveTargets } from '../app/LabelsView'

const children = (id: string, ls: Label[]) => labelTree(ls).nodes.get(id)?.children.map((n) => n.id) ?? []

let n = 0
beforeEach(() => {
  useDatabase(`label-tree-${Date.now()}-${n++}`)
  resetDeviceId()
})

const label = (id: string, parent: string | null, position: number, extra: Partial<Label> = {}): Label => ({
  id, name: id, color: '#64748b', position, icon: null, created_at: 0, deleted_at: null, workspace_id: null, parent_id: parent,
  group_by: '', sort_by: '', sort_dir: '', row_layout: '', hidden_props: [], undated: '', completed: '', manual_order: [], _clock: {}, ...extra,
} as Label)

async function tree() {
  return labelTree(await db.labels.toArray())
}

describe('labels of several workspaces (All workspaces)', () => {
  const state = { current: 'def', defaultId: 'def', list: [{ id: 'def', name: 'Personal', default: true }, { id: 'side', name: 'Side', default: false }] } as unknown as WorkspaceState
  const wsOf = labelWorkspaceOf(state)
  // Work in the default workspace (null), Meetings in it by its own id, Side in another workspace.
  const ls = [label('work', null, 1), label('meet', 'work', 1, { workspace_id: 'def' }), label('side', null, 2, { workspace_id: 'side' }), label('stray', 'work', 3, { workspace_id: 'side' })]

  it('null and the default workspace id are one workspace; a parent in another is no parent', () => {
    const t = labelTree(ls, wsOf)
    expect(children('work', ls)).toEqual(['meet', 'stray'])
    expect(t.nodes.get('meet')!.parent).toBe('work')
    expect(t.nodes.get('stray')!.parent).toBeNull()
  })

  it('offers only merge targets in the same effective workspace', () => {
    const groups = labelMenuGroups(ls[0], ls, { wsOf, rename: () => {}, move: () => {} })
    const merge = groups.flatMap((g) => g.items).find((i) => i.id === 'merge')
    expect(merge?.kind === 'picker' && merge.picker.source).toEqual([ls[1]])
  })

  it('refuses a cross-workspace merge before changing the source or its children', async () => {
    await db.workspaces.bulkPut(state.list)
    await db.labels.bulkPut(ls.slice(0, 3))
    expect((await mergeLabelsUndoable('work', 'side', 'Side')).entry).toBeNull()
    expect(await db.labels.bulkGet(['work', 'meet'])).toEqual(ls.slice(0, 2))
  })

  it('refuses nesting under a label of another workspace, and Move to never offers one', () => {
    expect(canNestLabel('side', 'work', ls, wsOf)).toBe(false)
    expect(canNestLabel('meet', 'work', ls, wsOf)).toBe(true)
    expect(moveTargets(ls[2], ls, wsOf).map((x) => x.id)).toEqual(['stray'])
    expect(moveTargets(ls[1], ls, wsOf).map((x) => x.id)).toEqual(['work'])
  })
})

describe('the label tree', () => {
  it('nests by parent_id, siblings by position, and walks every depth', () => {
    const ls = [label('work', null, 1), label('meet', 'work', 2), label('rev', 'work', 1), label('oneone', 'meet', 1), label('home', null, 2)]
    const t = labelTree(ls)
    expect(t.roots.map((r) => r.id)).toEqual(['work', 'home'])
    expect(children('work', ls)).toEqual(['rev', 'meet'])
    expect(flattenTree(labelTree(ls).nodes.get('work')!.children).map((n) => n.id).sort()).toEqual(['meet', 'oneone', 'rev'])
    expect(children('home', ls)).toEqual([])
  })

  it('shows a label whose parent is deleted or unknown at the top level', () => {
    const ls = [label('work', null, 1, { deleted_at: 5 }), label('meet', 'work', 2), label('lost', 'nowhere', 3)]
    expect(labelTree(ls).roots.map((r) => r.id)).toEqual(['meet', 'lost'])
  })

  it('breaks a concurrent cycle at the label whose parent was set last, the same on every device', () => {
    const a = label('a', 'b', 1, { _clock: { parent_id: { ts: 10, device: 'd1' } } })
    const b = label('b', 'a', 2, { _clock: { parent_id: { ts: 20, device: 'd2' } } })
    for (const order of [[a, b], [b, a]]) {
      const t = labelTree(order)
      expect(t.roots.map((r) => r.id)).toEqual(['b'])
      expect(t.nodes.get('a')!.parent).toBe('b')
    }
  })

  it('refuses a parent that is the label itself or one of its sublabels', () => {
    const ls = [label('work', null, 1), label('meet', 'work', 2), label('oneone', 'meet', 1)]
    expect(canNestLabel('work', 'work', ls)).toBe(false)
    expect(canNestLabel('work', 'oneone', ls)).toBe(false)
    expect(canNestLabel('oneone', 'work', ls)).toBe(true)
    expect(canNestLabel('meet', null, ls)).toBe(true)
    expect(canNestLabel('meet', 'gone', ls)).toBe(false)
  })
})

describe('moving labels', () => {
  it('nests a label with its parent and position in one batch, then moves it back to the top level', async () => {
    const work = await createLabel({ name: 'Work' })
    const rev = await createLabel({ name: 'Reviews' })
    const home = await createLabel({ name: 'Home' })
    const before = await db.outbox.count()
    expect(await nestLabel(rev, work)).toBe(true)
    const ops = (await db.outbox.orderBy('local').toArray()).slice(before)
    expect(ops.map((o) => o.field).sort()).toEqual(['parent_id', 'position'])
    expect((await db.labels.get(rev))?.parent_id).toBe(work)
    expect((await tree()).nodes.get(rev)?.parent).toBe(work)

    expect(await moveLabelTo(rev, { after: home }, null)).toBe(true)
    expect((await db.labels.get(rev))?.parent_id).toBeNull()
    expect((await tree()).roots.map((r) => r.item.name)).toEqual(['Work', 'Home', 'Reviews'])
  })

  it('refuses to move a label under its own sublabel and writes nothing', async () => {
    const work = await createLabel({ name: 'Work' })
    const meet = await createLabel({ name: 'Meetings' })
    await nestLabel(meet, work)
    const before = await db.outbox.count()
    expect(await nestLabel(work, meet)).toBe(false)
    expect(await db.outbox.count()).toBe(before)
    expect((await db.labels.get(work))?.parent_id ?? null).toBeNull()
  })

  it('steps a label among its siblings only', async () => {
    const work = await createLabel({ name: 'Work' })
    const a = await createLabel({ name: 'A' })
    const b = await createLabel({ name: 'B' })
    await createLabel({ name: 'Home' })
    await nestLabel(a, work)
    await nestLabel(b, work)
    await reorderLabel(b, -1)
    expect(labelTree(await db.labels.toArray()).nodes.get(work)!.children.map((n) => n.item.name)).toEqual(['B', 'A'])
    // First among its siblings: a step up changes nothing, even with top-level labels before it.
    const before = await db.outbox.count()
    await reorderLabel(b, -1)
    expect(await db.outbox.count()).toBe(before)
  })
})

describe('deleting and merging labels with sublabels', () => {
  it('moves the sublabels of a deleted label up one level, keeps their tasks, and Undo restores the tree', async () => {
    const work = await createLabel({ name: 'Work' })
    const meet = await createLabel({ name: 'Meetings' })
    const oneone = await createLabel({ name: '1:1s' })
    await nestLabel(meet, work)
    await nestLabel(oneone, meet)
    const task = await createTask({ title: 'Prepare' })
    await addLabel(task, oneone)
    expect(await subLabelCount(meet)).toBe(1)

    const r = await deleteLabelUndoable(meet)
    expect((await db.labels.get(oneone))?.parent_id).toBe(work)
    expect((await db.labels.get(oneone))?.deleted_at).toBeNull()
    expect((await db.tasks.get(task))?.labels).toEqual([oneone])

    await undoBatch(r.entry!.id)
    expect((await db.labels.get(meet))?.deleted_at).toBeNull()
    expect((await db.labels.get(oneone))?.parent_id).toBe(meet)
  })

  it('makes the sublabels of a deleted top-level label top level', async () => {
    const work = await createLabel({ name: 'Work' })
    const meet = await createLabel({ name: 'Meetings' })
    await nestLabel(meet, work)
    await deleteLabelUndoable(work)
    expect((await db.labels.get(meet))?.parent_id).toBeNull()
    expect((await tree()).roots.map((r) => r.id)).toEqual([meet])
  })

  it('moves the sublabels of a merged label under the target, except one whose subtree holds the target', async () => {
    const top = await createLabel({ name: 'Top' })
    const src = await createLabel({ name: 'Source' })
    const kid = await createLabel({ name: 'Kid' })
    const holder = await createLabel({ name: 'Holder' })
    const target = await createLabel({ name: 'Target' })
    await nestLabel(src, top)
    await nestLabel(kid, src)
    await nestLabel(holder, src)
    await nestLabel(target, holder)
    await mergeLabelsUndoable(src, target, 'Target')
    expect((await db.labels.get(kid))?.parent_id).toBe(target)
    expect((await db.labels.get(holder))?.parent_id).toBe(top)
    const t = await tree()
    expect(t.nodes.get(target)?.parent).toBe(holder)
    expect(t.nodes.get(kid)?.parent).toBe(target)
  })
})
