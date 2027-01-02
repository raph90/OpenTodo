// @vitest-environment happy-dom
// A label's board (OpenSpec change nested-labels, design D7): the List/Board switch only
// on a label with sublabels, "No sublabel" then the direct sublabels, and each kind of
// drop (another column, No sublabel, beside a card of another column, within a column,
// Shift+→) as one undoable write that keeps the task's other labels.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createLabel } from '../lib/labels'
import { LABEL_COLUMN, labelColumnKey } from '../lib/labelBoard'
import { createTask, mutate, resetDeviceId } from '../lib/ops'
import { loadLabelLayout, saveLabelLayout } from '../lib/sections'
import { undoBatch } from '../lib/undo'
import { click, flush, key, render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { TaskListView } from './TaskListView'
import { undoEntry } from '../test/undoEntry'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

// Work > Meetings > 1:1s, Work > Reviews; urgent stands alone.
async function work() {
  const w = await createLabel({ name: 'Work' })
  const meetings = await createLabel({ name: 'Meetings' })
  const reviews = await createLabel({ name: 'Reviews' })
  const ones = await createLabel({ name: '1:1s' })
  const urgent = await createLabel({ name: 'urgent' })
  await mutate('label', meetings, { parent_id: w, position: 1 })
  await mutate('label', reviews, { parent_id: w, position: 2 })
  await mutate('label', ones, { parent_id: meetings })
  const plan = await createTask({ title: 'Plan', labels: [w] })
  const agenda = await createTask({ title: 'Agenda', labels: [meetings, urgent] })
  const sam = await createTask({ title: 'Notes for Sam', labels: [ones] })
  const pr = await createTask({ title: 'Review PR', labels: [reviews] })
  const both = await createTask({ title: 'Both', labels: [reviews, meetings] })
  return { w, meetings, reviews, ones, urgent, plan, agenda, sam, pr, both }
}

const col = (root: ParentNode, key: string) => root.querySelector<HTMLElement>(`[data-column="${key}"]`)
const cardsIn = (root: ParentNode, key: string) => [...(col(root, key)?.querySelectorAll('[data-task-id]') ?? [])].map((e) => e.getAttribute('data-task-id'))
const card = (root: ParentNode, id: string) => root.querySelector<HTMLElement>(`[data-task-id="${id}"]`)!
const labelsOf = async (id: string) => (await db.tasks.get(id))!.labels
const pointer = (type: string, x: number, y: number) => new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y })

async function open(labelId: string, ready: string) {
  const r = await render(<TaskListView route={{ view: 'label', id: labelId }} />)
  await waitFor(() => r.container.querySelector(ready) !== null, ready)
  return r
}

/** Press a card, move over `target` at `y` (every box spans 100–140 px), release. */
async function dragOnto(li: HTMLElement, target: HTMLElement, y = 80) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top: 100, height: 40, bottom: 140, left: 0, right: 300, width: 300, x: 0, y: 100, toJSON: () => ({}) }))
  document.elementFromPoint = () => target
  await act(async () => {
    li.dispatchEvent(pointer('pointerdown', 10, 10))
    window.dispatchEvent(pointer('pointermove', 100, y))
  })
  await flush()
  await act(async () => { window.dispatchEvent(pointer('pointerup', 100, y)) })
}

describe('the List/Board switch', () => {
  it('is offered on a label with sublabels and opens the board, kept on this device', async () => {
    const f = await work()
    const r = await open(f.w, `[data-task-id="${f.plan}"]`)
    const display = r.container.querySelector<HTMLElement>('[data-page-header] [data-display-trigger]')!
    expect(display.textContent).toContain('List')
    await click(display)
    await waitFor(() => !!document.querySelector('[data-layout="board"]'), 'the layouts')
    expect([...document.querySelectorAll('[data-layout]')].map((b) => b.textContent)).toEqual(['List', 'Board'])
    await click(document.querySelector<HTMLElement>('[data-layout="board"]')!)
    await waitFor(() => !!col(r.container, LABEL_COLUMN), 'the board')
    expect(await loadLabelLayout(f.w)).toBe('board')
    await r.unmount()
  })

  it('is not offered on a label without sublabels, and a stored Board shows the list', async () => {
    const f = await work()
    await saveLabelLayout(f.urgent, 'board')
    const r = await open(f.urgent, `[data-task-id="${f.agenda}"]`)
    expect(r.container.querySelector('[data-column]')).toBeNull()
    const display = r.container.querySelector<HTMLElement>('[data-page-header] [data-display-trigger]')
    if (display) {
      await click(display)
      await flush()
    }
    expect(document.querySelector('[data-layout]')).toBeNull()
    await r.unmount()
  })
})

describe('the label board', () => {
  it('reads No sublabel, then the direct sublabels; a grandchild counts in its child, two siblings in the first', async () => {
    const f = await work()
    await saveLabelLayout(f.w, 'board')
    const r = await open(f.w, `[data-task-id="${f.sam}"]`)
    expect([...r.container.querySelectorAll('[data-column]')].map((c) => c.getAttribute('data-column')))
      .toEqual([LABEL_COLUMN, labelColumnKey(f.meetings), labelColumnKey(f.reviews)])
    expect(col(r.container, LABEL_COLUMN)!.getAttribute('aria-label')).toBe('No sublabel, 1 open task')
    expect(cardsIn(r.container, LABEL_COLUMN)).toEqual([f.plan])
    expect(cardsIn(r.container, labelColumnKey(f.meetings))).toEqual([f.agenda, f.sam, f.both])
    expect(cardsIn(r.container, labelColumnKey(f.reviews))).toEqual([f.pr])
    // A card leaves out its column's chip and keeps the others.
    expect(card(r.container, f.agenda).textContent).toContain('urgent')
    expect(card(r.container, f.agenda).textContent).not.toContain('Meetings')
    // No quick add and no section menu in a sublabel's column.
    expect(r.container.querySelector('[data-column-add]')).toBeNull()
    await r.unmount()
  })

  it('a drop on another column swaps the sublabel, keeps the others, and Undo restores it', async () => {
    const f = await work()
    await saveLabelLayout(f.w, 'board')
    const r = await open(f.w, `[data-task-id="${f.agenda}"]`)
    await dragOnto(card(r.container, f.agenda), col(r.container, labelColumnKey(f.reviews))!)
    await waitFor(async () => (await labelsOf(f.agenda)).includes(f.reviews), 'the new sublabel')
    expect(await labelsOf(f.agenda)).toEqual([f.urgent, f.reviews])
    await waitFor(() => cardsIn(r.container, labelColumnKey(f.reviews)).includes(f.agenda), 'the card in Reviews')
    const entry = await undoEntry((e) => e.label === 'Moved to Reviews')
    await act(async () => { await undoBatch(entry.id) })
    expect(await labelsOf(f.agenda)).toEqual([f.meetings, f.urgent])
    await r.unmount()
  })

  it('a card placed by a grandchild drops the grandchild', async () => {
    const f = await work()
    await saveLabelLayout(f.w, 'board')
    const r = await open(f.w, `[data-task-id="${f.sam}"]`)
    await dragOnto(card(r.container, f.sam), col(r.container, labelColumnKey(f.reviews))!)
    await waitFor(async () => (await labelsOf(f.sam)).join() === f.reviews, 'Reviews in place of 1:1s')
    await r.unmount()
  })

  it('a drop on No sublabel removes the sublabel and adds the label', async () => {
    const f = await work()
    await saveLabelLayout(f.w, 'board')
    const r = await open(f.w, `[data-task-id="${f.pr}"]`)
    await dragOnto(card(r.container, f.pr), col(r.container, LABEL_COLUMN)!)
    await waitFor(async () => (await labelsOf(f.pr)).join() === f.w, 'Work in place of Reviews')
    await waitFor(() => cardsIn(r.container, LABEL_COLUMN).includes(f.pr), 'the card in No sublabel')
    expect((await undoEntry((e) => e.label === 'Moved to No sublabel')).label).toBe('Moved to No sublabel')
    await r.unmount()
  })

  it('a drop beside a card of another column moves the card and places it there, in one batch', async () => {
    const f = await work()
    await saveLabelLayout(f.w, 'board')
    const r = await open(f.w, `[data-task-id="${f.pr}"]`)
    // Above "Notes for Sam" (the top half of its box).
    await dragOnto(card(r.container, f.pr), card(r.container, f.sam), 105)
    await waitFor(() => cardsIn(r.container, labelColumnKey(f.meetings)).join() === [f.agenda, f.pr, f.sam, f.both].join(), 'the card placed in Meetings')
    expect(await labelsOf(f.pr)).toEqual([f.meetings])
    const entry = await undoEntry((e) => e.label === 'Moved to Meetings')
    expect(entry.inverse.map((c) => c.entity).sort()).toEqual(['label', 'task'])
    await act(async () => { await undoBatch(entry.id) })
    expect(await labelsOf(f.pr)).toEqual([f.reviews])
    expect((await db.labels.get(f.w))!.manual_order ?? []).toEqual([])
    await r.unmount()
  })

  it('a drop within a column reorders only', async () => {
    const f = await work()
    await saveLabelLayout(f.w, 'board')
    const r = await open(f.w, `[data-task-id="${f.both}"]`)
    await dragOnto(card(r.container, f.both), card(r.container, f.agenda), 105)
    await waitFor(() => cardsIn(r.container, labelColumnKey(f.meetings))[0] === f.both, 'Both first')
    expect(await labelsOf(f.both)).toEqual([f.reviews, f.meetings])
    // The label's manual order holds the move; the cards below it read as unplaced, after it.
    expect((await db.labels.get(f.w))!.manual_order).toContain(f.both)
    expect((await undoEntry((e) => e.label === 'Order changed')).label).toBe('Order changed')
    await r.unmount()
  })

  it('keeps a viewer card in its column on Shift+→', async () => {
    const f = await work()
    await db.tasks.update(f.plan, { project_id: 'shared' })
    await db.memberships.put({ projectId: 'shared', role: 'viewer', ownerId: 'ana', members: [] })
    await saveLabelLayout(f.w, 'board')
    const r = await open(f.w, `[data-task-id="${f.plan}"]`)
    await click(card(r.container, f.plan).querySelector('[data-row-open]')!)
    await waitFor(() => card(r.container, f.plan).getAttribute('aria-current') === 'true', 'selected')
    await key(document.activeElement ?? document.body, 'ArrowRight', { shiftKey: true })
    await flush()
    expect(await labelsOf(f.plan)).toEqual([f.w])
    await r.unmount()
  })

  it('Shift+→ moves the selected card to the next column', async () => {
    const f = await work()
    await saveLabelLayout(f.w, 'board')
    const r = await open(f.w, `[data-task-id="${f.plan}"]`)
    await click(r.container.querySelector(`[data-task-id="${f.plan}"] [data-row-open]`)!)
    await waitFor(() => card(r.container, f.plan).getAttribute('aria-current') === 'true', 'selected')
    await key(document.activeElement ?? document.body, 'ArrowRight', { shiftKey: true })
    await waitFor(async () => (await labelsOf(f.plan)).join() === [f.w, f.meetings].join(), 'Meetings added')
    await r.unmount()
  })
})
