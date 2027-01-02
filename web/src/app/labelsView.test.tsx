// @vitest-environment happy-dom
// Labels page and menu (OpenSpec change labels-and-menus, tasks 5.1–5.4).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { addLabel, createLabel, labelTree, nestLabel, toggleCollapsedLabel } from '../lib/labels'
import { createTask, resetDeviceId } from '../lib/ops'
import type { Label } from '../lib/types'
import { click, flush, key, render, type, spokenText, visibleText, waitFor } from '../ui/test-utils'
import { duplicatePair, labelDropAt, labelDropEntry, labelMenuGroups, moveTargets } from './LabelsView'
import { LabelsView } from './LabelsPage'
import { ActionMenu, loadCatalogue } from '../ui'
import { hasSubLabels } from './filter/ConditionEditor'

beforeEach(async () => { await db.delete(); await db.open(); resetDeviceId() })

const route = { view: 'labels' } as const
const labelOps = async () => (await db.outbox.toArray()).filter((o) => o.entity === 'label')
/** Until the clock has moved on, so labels created one after another get distinct timestamps. */
async function tick() {
  const t = Date.now()
  while (Date.now() === t) await flush()
}

async function seed(names: string[]): Promise<string[]> {
  const ids: string[] = []
  for (const n of names) { ids.push(await createLabel({ name: n })); await tick() }
  await db.outbox.clear()
  return ids
}

/** Renders the page and waits until it shows this test's labels (a shared live snapshot may still hold the previous test's for a moment). */
async function renderPage(ready: () => boolean) {
  const r = await render(<LabelsView route={route} />)
  await waitFor(ready, 'the page with this test’s labels')
  return r
}
const shows = (id: string) => () => !!document.querySelector(`[data-label-row="${id}"]`)

const menuItem = (label: string) => [...document.querySelectorAll('[data-menu-label]')].find((e) => e.getAttribute('data-menu-label') === label) as HTMLElement

describe('label menu groups (5.1)', () => {
  const l = (id: string, name: string): Label => ({ id, name, color: '#ef4444', position: 1, created_at: 0, deleted_at: null, _clock: {} } as Label)
  it('the merge picker never lists the source label', () => {
    const labels = [l('a', 'errand'), l('b', 'call'), l('c', 'home')]
    const merge = labelMenuGroups(labels[0], labels, { rename: () => {}, move: () => {} }).flatMap((g) => g.items).find((i) => i.id === 'merge')
    expect(merge?.kind).toBe('picker')
    if (merge?.kind === 'picker') expect((merge.picker.source as Label[]).map((x) => x.id)).toEqual(['b', 'c'])
  })

  // phone-control-facts: a tap on the row opens the label, never the badge's tooltip.
  it('a duplicate label says what the badge means under Merge into, where a tap reads it', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), media: q, addEventListener() {}, removeEventListener() {} }))
    const labels = [l('a', 'Errand'), l('b', 'errand')]
    const actions = { rename: () => {}, move: () => {} }
    const mergeOf = (duplicate: boolean) => labelMenuGroups(labels[0], labels, { ...actions, duplicate }).flatMap((g) => g.items).find((i) => i.id === 'merge')
    expect(mergeOf(false)?.description).toBeUndefined()
    const r = await render(<ActionMenu label="Menu for label Errand" groups={labelMenuGroups(labels[0], labels, { ...actions, duplicate: true })} open onOpenChange={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-action="merge"]'), 'the menu')
    expect(document.querySelector('[data-action="merge"]')!.textContent).toContain('Another label has this name. Merge them from the menu or the banner on the labels page.')
    await r.unmount()
    vi.unstubAllGlobals()
  })
})

describe('labels page (5.1, 5.3)', () => {
  it('Numbers on the overview: "errand" shows 3 and "home" none (quiet-sidebar 1.2)', async () => {
    const [errand] = await seed(['errand', 'home'])
    for (const title of ['A', 'B', 'C']) await addLabel(await createTask({ title }), errand)
    const r = await renderPage(shows(errand))
    const row = (id: string) => document.querySelector(`[data-label-row="${id}"] [data-label-open]`)!
    await waitFor(() => visibleText(row(errand)).trim() === 'errand3')
    expect(spokenText(row(errand))).toBe('errand3 open tasks')
    const home = [...document.querySelectorAll('[data-label-row] [data-label-open]')].find((b) => b.textContent === 'home')
    expect(home).toBeTruthy()
    await r.unmount()
  })

  it('the delete dialog shows how many tasks carry the label, and Cancel queues no op', async () => {
    const [errand] = await seed(['errand', 'call'])
    const t1 = await createTask({ title: 'Buy milk' })
    const t2 = await createTask({ title: 'Post office' })
    await addLabel(t1, errand); await addLabel(t2, errand)
    await db.outbox.clear()
    const r = await renderPage(shows(errand))
    await click(document.querySelector('button[aria-label="Menu for label errand"]')!)
    await waitFor(() => !!menuItem('Delete label…'), 'the label menu')
    await click(menuItem('Delete label…'))
    await waitFor(() => !!document.querySelector('[role="alertdialog"]')?.textContent?.includes('It is removed from 2 tasks'), 'the confirmation with the count')
    const dialog = document.querySelector('[role="alertdialog"]')!
    expect(dialog.textContent).toContain('It is removed from 2 tasks')
    await click([...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Cancel')!)
    await waitFor(() => !document.querySelector('[role="alertdialog"]'), 'the confirmation closed')
    expect(await db.outbox.count()).toBe(0)
    expect((await db.labels.get(errand))?.deleted_at).toBeNull()
    await r.unmount()
  })

  it('F2 renames in place', async () => {
    const [errand] = await seed(['errand', 'call'])
    const r = await renderPage(shows(errand))
    const open = document.querySelector(`[data-label-row="${errand}"] [data-label-open]`) as HTMLElement
    open.focus()
    await key(open, 'F2')
    await waitFor(() => !!document.querySelector('input[aria-label="Label name"]'), 'the rename field')
    const input = document.querySelector('input[aria-label="Label name"]') as HTMLInputElement
    expect(input).toBeTruthy()
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      set.call(input, 'errands')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await key(input, 'Enter')
    await waitFor(async () => (await db.labels.get(errand))?.name === 'errands', 'the new name stored')
    await r.unmount()
  })

  it('Alt+Up moves the row with one op and keeps focus on it', async () => {
    const ids = await seed(['a', 'b', 'c'])
    const r = await renderPage(() => [...document.querySelectorAll('[data-label-row]')].map((e) => e.getAttribute('data-label-row')).join() === ids.join())
    const open = () => document.querySelector(`[data-label-row="${ids[2]}"] [data-label-open]`) as HTMLElement
    open().focus()
    await key(open(), 'ArrowUp', { altKey: true })
    await waitFor(() => document.querySelectorAll('[data-label-row]')[1]?.getAttribute('data-label-row') === ids[2] && document.activeElement === open(), 'the label moved up, focus kept')
    expect(await labelOps()).toHaveLength(1)
    const order = [...document.querySelectorAll('[data-label-row]')].map((e) => e.getAttribute('data-label-row'))
    expect(order).toEqual([ids[0], ids[2], ids[1]])
    expect(document.activeElement).toBe(open())
    expect(document.querySelector(`[data-label-row="${ids[2]}"] [role="status"]`)?.textContent).toBe('c moved to position 2 of 3')
    await r.unmount()
  })

  it('shows the empty state with a New label action', async () => {
    const r = await renderPage(() => document.body.textContent!.includes('No labels yet'))
    expect(document.body.textContent).toContain('No labels yet')
    expect([...document.querySelectorAll('button')].filter((b) => b.textContent?.includes('New label')).length).toBeGreaterThanOrEqual(2)
    await r.unmount()
  })

  it('the duplicate banner merges the pair after a confirmation, and Swap changes which is kept', async () => {
    const now = Date.now()
    await db.labels.bulkPut([
      { id: 'x1', name: 'Errand', color: '#ef4444', position: 1, created_at: now, deleted_at: null, _clock: {} } as Label,
      { id: 'x2', name: 'errand', color: '#3b82f6', position: 2, created_at: now, deleted_at: null, _clock: {} } as Label,
    ])
    const r = await renderPage(() => !!document.querySelector('[data-testid="duplicate-banner"]'))
    const banner = document.querySelector('[data-testid="duplicate-banner"]')!
    expect(banner.textContent).toContain('Merge “Errand” into “errand”?')
    await click([...banner.querySelectorAll('button')].find((b) => b.textContent === 'Swap')!)
    await waitFor(() => !!document.querySelector('[data-testid="duplicate-banner"]')?.textContent?.includes('Merge “errand” into “Errand”?'), 'the swapped banner')
    await click([...document.querySelectorAll('[data-testid="duplicate-banner"] button')].find((b) => b.textContent?.includes('Merge…'))!)
    await waitFor(() => !!document.querySelector('[role="alertdialog"]'), 'the merge confirmation')
    const dialog = document.querySelector('[role="alertdialog"]')!
    await click([...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Merge')!)
    // Waits for the merge itself, not a fixed delay: it failed under load (wave 6).
    await waitFor(async () => (await db.labels.get('x2'))?.deleted_at != null, 'the merged label deleted')
    expect((await db.labels.get('x2'))?.deleted_at).not.toBeNull()
    expect((await db.labels.get('x1'))?.deleted_at).toBeNull()
    await r.unmount()
  })
})

describe('sublabels on the labels page (nested-labels 4)', () => {
  const rows = () => [...document.querySelectorAll('[data-label-row]')].map((e) => [e.getAttribute('data-label-row'), e.getAttribute('data-label-depth') ?? '0'])

  it('indents sublabels under their parent and folds them with the arrow and the Left key', async () => {
    const [work, home] = await seed(['Work', 'Home'])
    const meet = await createLabel({ name: 'Meetings' })
    await nestLabel(meet, work)
    const r = await renderPage(() => rows().length === 3 && rows()[1]?.[0] === meet)
    expect(rows()).toEqual([[work, '0'], [meet, '1'], [home, '0']])
    // The focusable name says whether the sublabels show; a label without any says nothing.
    const expanded = (id: string) => document.querySelector(`[data-label-row="${id}"] [data-label-open]`)!.getAttribute('aria-expanded')
    expect([expanded(work), expanded(meet)]).toEqual(['true', null])
    await click(document.querySelector(`[data-label-fold="${work}"]`)!)
    await waitFor(() => rows().length === 2, 'Meetings folded away')
    expect(expanded(work)).toBe('false')
    expect(rows()).toEqual([[work, '0'], [home, '0']])
    const open = document.querySelector(`[data-label-row="${work}"] [data-label-open]`) as HTMLElement
    open.focus()
    await key(open, 'ArrowRight')
    await waitFor(() => rows().length === 3, 'Meetings shown again')
    await key(document.querySelector(`[data-label-row="${work}"] [data-label-open]`) as HTMLElement, 'ArrowLeft')
    await waitFor(() => rows().length === 2, 'folded by the Left key')
    await toggleCollapsedLabel(work, false)
    await r.unmount()
  })

  it('Move to nests a label under another in one write, and Top level takes it out', async () => {
    const [work, meet] = await seed(['Work', 'Meetings'])
    const r = await renderPage(shows(meet))
    const groups = labelMenuGroups((await db.labels.get(meet))!, (await db.labels.toArray()), { rename: () => {}, move: () => {} })
    const moveTo = groups.flatMap((g) => g.items).find((i) => i.id === 'move-to')
    expect(moveTo?.kind).toBe('picker')
    if (moveTo?.kind !== 'picker') throw new Error('no picker')
    const targets = moveTo.picker.source as { id: string; name: string }[]
    // Never itself; Top level first.
    expect(targets.map((x) => x.name)).toEqual(['Top level', 'Work'])
    await act(async () => { moveTo.picker.onPick(targets[1] as never) })
    await waitFor(async () => (await db.labels.get(meet))?.parent_id === work, 'nested under Work')
    // One write on that label alone: its parent and its place among the new siblings.
    expect((await labelOps()).map((o) => [o.entityId, o.field]).sort()).toEqual([[meet, 'parent_id'], [meet, 'position']])
    await waitFor(() => rows().some(([id, d]) => id === meet && d === '1'), 'drawn indented')
    // Work can't go under its own sublabel.
    const workTargets = labelMenuGroups((await db.labels.get(work))!, await db.labels.toArray(), { rename: () => {}, move: () => {} })
      .flatMap((g) => g.items).find((i) => i.id === 'move-to')
    if (workTargets?.kind === 'picker') expect((workTargets.picker.source as { name: string }[]).map((x) => x.name)).toEqual(['Top level'])
    await act(async () => { moveTo.picker.onPick(targets[0] as never) })
    await waitFor(async () => (await db.labels.get(meet))?.parent_id === null, 'back at the top level')
    await r.unmount()
  })
})

describe('dragging a label with two lists on screen (nested-labels D2)', () => {
  it("nests under the row under the pointer, not the same label's row in the other list", async () => {
    const [work, home] = await seed(['Work', 'Home'])
    const r = await render(<><LabelsView route={route} /><LabelsView route={route} /></>)
    await waitFor(() => document.querySelectorAll(`[data-label-row="${work}"]`).length === 2, 'both lists')
    const second = (id: string) => document.querySelectorAll<HTMLElement>(`[data-label-row="${id}"]`)[1]
    const over = second(work)
    over.getBoundingClientRect = () => ({ top: 100, height: 40, bottom: 140, left: 0, right: 200, width: 200, x: 0, y: 100, toJSON: () => ({}) }) as DOMRect
    const real = document.elementFromPoint.bind(document)
    document.elementFromPoint = () => over
    try {
      await act(async () => { second(home).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 })) })
      await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 20, clientY: 120 })) })
      await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', clientX: 20, clientY: 120 })) })
    } finally {
      document.elementFromPoint = real
    }
    await waitFor(async () => (await db.labels.get(home))?.parent_id === work, 'Home under Work')
    await r.unmount()
  })
})

describe('label appearance (menus-one-order)', () => {
  async function openAppearance(labelId: string) {
    const labels = (await db.labels.toArray()).filter((l) => !l.deleted_at)
    const label = labels.find((l) => l.id === labelId)!
    const r = await render(<ActionMenu label="Menu" groups={labelMenuGroups(label, labels, { rename: () => {}, move: () => {} })} open onOpenChange={() => {}} />)
    await waitFor(() => !!menuItem('Appearance…'), 'the menu')
    await click(menuItem('Appearance…'))
    await waitFor(() => !!document.querySelector('[data-colour-choice]'), 'the colours')
    return r
  }

  it('picking a colour queues one op', async () => {
    const [errand] = await seed(['errand'])
    const r = await openAppearance(errand)
    await click(document.querySelector('[role="radio"][data-hue-option="teal"]')!)
    await waitFor(async () => (await labelOps()).length > 0, 'the colour op')
    const ops = await labelOps()
    expect(ops).toHaveLength(1)
    expect(ops[0]).toMatchObject({ field: 'color', value: '#14b8a6' })
    await r.unmount()
  })

  it('picking an icon queues one op on the label and the row shows it (label-icons)', async () => {
    await loadCatalogue()
    const [errand] = await seed(['errand'])
    const r = await openAppearance(errand)
    await waitFor(() => document.querySelector('[data-icon-option="rocket"]') !== null, 'the icon picker')
    const input = document.querySelector<HTMLInputElement>('[data-icon-picker] input[role="combobox"]')!
    await type(input, 'rocket')
    await waitFor(() => !!document.querySelector('[data-icon-option="rocket"][data-active]'), 'rocket active')
    await key(input, 'Enter')
    await waitFor(async () => (await db.labels.get(errand))?.icon === 'rocket', 'the icon written')
    const ops = await labelOps()
    expect(ops).toHaveLength(1)
    expect(ops[0]).toMatchObject({ field: 'icon', value: 'rocket' })
    await r.unmount()
  })

  it('the colours are touch targets, without "No colour", and the current one is checked', async () => {
    const [errand] = await seed(['errand'])
    const r = await openAppearance(errand)
    const radios = [...document.querySelectorAll('[role="radio"]')]
    expect(radios).toHaveLength(12)
    expect(radios.every((b) => b.className.includes('touch-target'))).toBe(true)
    expect(radios.filter((b) => b.getAttribute('aria-checked') === 'true')).toHaveLength(1)
    await r.unmount()
  })
})

describe('sublabel helpers (nested-labels 4)', () => {
  const l = (id: string, parent: string | null, position: number): Label => ({ id, name: id, color: '#ef4444', position, parent_id: parent, created_at: 0, deleted_at: null, _clock: {} } as unknown as Label)
  const ls = [l('Work', null, 1), l('Meetings', 'Work', 1), l('1:1s', 'Meetings', 1), l('Home', null, 2)]

  it('Move to lists every label outside its own subtree, with its path', () => {
    expect(moveTargets(ls[0], ls).map((x) => x.id)).toEqual(['Home'])
    expect(moveTargets(ls[3], ls).map((x) => [x.id, x.path.join('/')])).toEqual([['Work', ''], ['Meetings', 'Work'], ['1:1s', 'Work/Meetings']])
  })

  it("a drop below an open parent stays at the parent's level; only the middle nests", () => {
    const tree = labelTree(ls)
    expect(labelDropEntry(tree, { id: 'Work', zone: 'after' })).toMatchObject({ parent_id: null, at: { after: 'Work' } })
    expect(labelDropEntry(tree, { id: 'Work', zone: 'inside' })?.parent_id).toBe('Work')
    expect(labelDropEntry(tree, { id: 'Meetings', zone: 'before' })).toMatchObject({ parent_id: 'Work', at: { before: 'Meetings' } })
  })
})

describe('helpers (5.3, 5.4)', () => {
  it('drop placement: the top quarter places before, the middle nests, the bottom quarter after (nested-labels D2)', () => {
    expect(labelDropAt('b', 101, 100, 40)).toEqual({ id: 'b', zone: 'before' })
    expect(labelDropAt('b', 120, 100, 40)).toEqual({ id: 'b', zone: 'inside' })
    expect(labelDropAt('b', 138, 100, 40)).toEqual({ id: 'b', zone: 'after' })
  })

  it('finds the first pair of labels sharing a name ignoring case', () => {
    const l = (id: string, name: string) => ({ id, name } as Label)
    expect(duplicatePair([l('1', 'a'), l('2', 'Errand'), l('3', 'errand ')])?.map((x) => x.id)).toEqual(['2', '3'])
    expect(duplicatePair([l('1', 'a'), l('2', 'b')])).toBeNull()
  })
})

describe('Include sublabels in the filter builder (nested-labels 2.1)', () => {
  const l = (id: string, name: string, parent: string | null = null) => ({ id, name, parent_id: parent, deleted_at: null } as unknown as Label)
  it('finds the label as evaluation does, ignoring case', () => {
    const ls = [l('w', 'Work'), l('m', 'Meetings', 'w'), l('h', 'Home')]
    expect(hasSubLabels(ls, 'work')).toBe(true)
    expect(hasSubLabels(ls, 'WORK')).toBe(true)
    expect(hasSubLabels(ls, 'home')).toBe(false)
    expect(hasSubLabels(ls, 'nowhere')).toBe(false)
  })
})
