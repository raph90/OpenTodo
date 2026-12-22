// @vitest-environment happy-dom
// A task's effects on its page (fork: task-effects): the Add menu offers Activity and Stat,
// the Effects line names what completing the task moves, and a part opens its editor.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { createActivity } from '../../lib/activityActions'
import { db } from '../../lib/db'
import { setHabitsOn } from '../../lib/habitPrefs'
import { setGoalsOn } from '../../lib/goalPrefs'
import { createTask, mutateMany } from '../../lib/ops'
import { createStat, deleteStat } from '../../lib/statActions'
import { click, flush, key, render, type, visibleText } from '../../ui/test-utils'
import { TaskFacts } from './TaskFacts'
import { taskActivityEdit } from '../../lib/activityLinks'
import { open, ME, setupTaskDetailTests, waitFor } from './taskDetail.testkit'

setupTaskDetailTests()

const dialog = (which: string) => document.querySelector<HTMLElement>(`[data-task-dialog="${which}"]`)
const line = () => document.querySelector<HTMLElement>('[data-facet="effects"]')

describe('effects on the task page', () => {
  it('with no activity yet, Add offers no Activity', async () => {
    await setHabitsOn(true)
    const id = await createTask({ title: 'Tidy up' })
    const view = await open(id)
    await flush()
    expect((await view.addItems()).some((i) => i.textContent?.includes('Activity'))).toBe(false)
    await view.unmount()
  })

  it('with Goals off, Add offers no Stat and the line shows none', async () => {
    const energy = await createStat({ title: 'Energy' })
    const id = await createTask({ title: 'Run' })
    await mutateMany([{ entity: 'effect', entityId: 'e0', patch: { source_kind: 'task', source_id: id, target_kind: 'stat', target_id: energy, trigger: '', amount: 2, position: 1, created_at: 1, deleted_at: null } }])
    const view = await open(id)
    await flush()
    expect(line()).toBeNull()
    expect((await view.addItems()).some((i) => i.textContent?.includes('Stat'))).toBe(false)
    await view.unmount()
  })

  it('Add offers Stat while Goals is on and there is one; points added show on the Effects line', async () => {
    const energy = await createStat({ title: 'Energy' })
    await setGoalsOn(true)
    const id = await createTask({ title: 'Go for a run' })
    const view = await open(id)
    expect(line()).toBeNull()
    await view.add('Stat')
    await waitFor(() => !!dialog('effects')?.querySelector(`[data-task-stat-pick] option[value="${energy}"]`), 'the stat editor')
    const select = dialog('effects')!.querySelector<HTMLSelectElement>('[data-task-stat-pick]')!
    select.value = energy
    select.dispatchEvent(new Event('change', { bubbles: true }))
    await type(dialog('effects')!.querySelector<HTMLInputElement>('[data-task-stat-new-points]')!, '5')
    await click(dialog('effects')!.querySelector<HTMLButtonElement>('[data-task-stat-add] button[type="submit"]')!)
    await waitFor(async () => (await db.effects.toArray()).some((e) => e.source_kind === 'task' && e.source_id === id && e.target_id === energy && e.amount === 5), 'the effect')
    await waitFor(() => !!line() && visibleText(line()!).includes('+5 Energy'), 'the Effects line')
    // Set, Stat leaves Add: the line's part opens the editor.
    expect((await view.addItems()).some((i) => i.textContent?.includes('Stat'))).toBe(false)
    await view.unmount()
  })

  it('Add offers Activity while Habits is on; a linked activity shows on the line and Link activity leaves the header menu', async () => {
    await setHabitsOn(true)
    const walk = await createActivity({ title: 'Walk', serving: 1, unit: 'km' })
    const id = await createTask({ title: 'Walk to the shop' })
    const view = await open(id)
    await waitFor(async () => (await view.addItems()).some((i) => i.textContent?.includes('Activity')), 'Activity in Add')
    expect(document.body.textContent).not.toContain('Link activity…')
    await mutateMany([taskActivityEdit(id, walk, ME)])
    await flush()
    await waitFor(() => !!line() && visibleText(line()!).includes('Walk'), 'the Effects line')
    await click(line()!.querySelector<HTMLButtonElement>('button[data-part^="effect:"]')!)
    await waitFor(() => !!dialog('effects')?.querySelector('[role="combobox"], input'), 'the activity picker')
    await view.unmount()
  })

  it('a deleted activity leaves the line, and Activity comes back to Add (the link kept for a restore)', async () => {
    await setHabitsOn(true)
    const walk = await createActivity({ title: 'Walk', serving: 1, unit: 'km' })
    await createActivity({ title: 'Swim', serving: 1, unit: '' })
    const id = await createTask({ title: 'Walk to the shop' })
    await mutateMany([taskActivityEdit(id, walk, ME)])
    await mutateMany([{ entity: 'task', entityId: walk, patch: { deleted_at: Date.now() } }])
    const view = await open(id)
    await flush()
    expect(line()).toBeNull()
    expect((await view.addItems()).map((i) => i.textContent)).toContain('Activity')
    expect((await db.effects.toArray()).some((e) => e.source_id === id && e.target_id === walk && !e.deleted_at)).toBe(true)
    await view.unmount()
  })

  it("an occurrence goes by its series: a habit's occurrence offers no Activity, a done occurrence of an open series does", async () => {
    await setHabitsOn(true)
    await createActivity({ title: 'Walk', serving: 1, unit: 'km' })
    const habit = await createTask({ title: 'Stretch', due: { date: '2026-10-14' }, recurrence: 'every day' })
    await mutateMany([{ entity: 'task', entityId: habit, patch: { habit: true } }])
    const habitDay = await createTask({ title: 'Stretch', due: { date: '2026-10-13' } })
    await mutateMany([{ entity: 'task', entityId: habitDay, patch: { series_id: habit } }])
    let view = await open(habitDay)
    await flush()
    expect((await view.addItems()).some((i) => i.textContent?.includes('Activity'))).toBe(false)
    await view.unmount()
    const bins = await createTask({ title: 'Bins', due: { date: '2026-10-14' }, recurrence: 'every week' })
    const done = await createTask({ title: 'Bins', due: { date: '2026-10-07' } })
    await mutateMany([{ entity: 'task', entityId: done, patch: { series_id: bins, completed_at: Date.now() } }])
    view = await open(done)
    await flush()
    expect((await view.addItems()).some((i) => i.textContent?.includes('Activity'))).toBe(true)
    await view.unmount()
  })

  it("an occurrence reads, edits and adds its series' effects, never its own", async () => {
    await setGoalsOn(true)
    const energy = await createStat({ title: 'Energy' })
    const focus = await createStat({ title: 'Focus' })
    const bins = await createTask({ title: 'Bins', due: { date: '2026-10-14' }, recurrence: 'every week' })
    const day = await createTask({ title: 'Bins', due: { date: '2026-10-07' } })
    await mutateMany([
      { entity: 'task', entityId: day, patch: { series_id: bins } },
      { entity: 'effect', entityId: 'e8', patch: { source_kind: 'task', source_id: bins, target_kind: 'stat', target_id: energy, trigger: '', amount: 3, cap: null, position: 1, created_at: 1, deleted_at: null } },
    ])
    const view = await open(day)
    await waitFor(() => visibleText(line() ?? document.body).includes('+3 Energy'), "the series' effect on the occurrence")
    await click(line()!.querySelector<HTMLElement>('[data-part-id], button')!)
    const points = () => dialog('effects')?.querySelector<HTMLInputElement>('[data-task-stat-points="e8"]') ?? null
    await waitFor(() => !!points(), 'the points field')
    points()!.focus()
    await type(points()!, '6')
    await key(points()!, 'Enter')
    await waitFor(async () => (await db.effects.get('e8'))?.amount === 6, "the series' effect edited")
    // Adding one: its source is the series.
    const pick = dialog('effects')!.querySelector<HTMLSelectElement>('[data-task-stat-pick]')!
    await act(async () => { pick.value = focus; pick.dispatchEvent(new Event('change', { bubbles: true })) })
    await type(dialog('effects')!.querySelector<HTMLInputElement>('[data-task-stat-new-points]')!, '2')
    await act(async () => { dialog('effects')!.querySelector('[data-task-stat-add]')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(async () => (await db.effects.toArray()).some((e) => e.target_id === focus && !e.deleted_at), 'the new effect')
    const sources = (await db.effects.toArray()).filter((e) => !e.deleted_at).map((e) => e.source_id)
    expect(sources).toEqual([bins, bins])
    await view.unmount()
  })

  it('the task page lists Effects as a fact, and its Add offers Stat', async () => {
    const energy = await createStat({ title: 'Energy' })
    await setGoalsOn(true)
    const id = await createTask({ title: 'Swim' })
    const r = await render(<TaskFacts task={(await db.tasks.get(id))!} userId={ME} readOnly={false} projects={[]} labelMap={new Map()} childCount={0} />)
    await click(r.container.querySelector<HTMLButtonElement>('button[aria-label="Add a property"]')!)
    await waitFor(() => [...document.querySelectorAll('[role="menuitem"]')].some((i) => i.textContent?.includes('Stat')), 'Stat in Add')
    await key(document.activeElement!, 'Escape')
    await mutateMany([{ entity: 'effect', entityId: 'e2', patch: { source_kind: 'task', source_id: id, target_kind: 'stat', target_id: energy, trigger: '', amount: 4, position: 1, created_at: 1, deleted_at: null } }])
    await waitFor(() => r.container.querySelector('[data-fact="effects"]')?.textContent?.includes('+4 Energy') ?? false, 'the Effects fact')
    await r.unmount()
  })

  it('only live effort stats: a measured stat is no choice, a deleted stat neither shows nor blocks Stat', async () => {
    await setGoalsOn(true)
    const energy = await createStat({ title: 'Energy' })
    await createStat({ title: 'Weight', kind: 'measured' })
    const id = await createTask({ title: 'Stretch' })
    await mutateMany([{ entity: 'effect', entityId: 'e3', patch: { source_kind: 'task', source_id: id, target_kind: 'stat', target_id: energy, trigger: '', amount: 2, position: 1, created_at: 1, deleted_at: null } }])
    await deleteStat({ id: energy, title: 'Energy' })
    const fresh = await createStat({ title: 'Focus' })
    const view = await open(id)
    await flush()
    expect(line()).toBeNull()
    await view.add('Stat')
    await waitFor(() => !!dialog('effects')?.querySelector(`[data-task-stat-pick] option[value="${fresh}"]`), 'the stat editor')
    const options = [...dialog('effects')!.querySelectorAll<HTMLOptionElement>('[data-task-stat-pick] option')].map((o) => o.textContent)
    expect(options).toEqual(['Choose a stat…', 'Focus'])
    expect(dialog('effects')!.querySelector('[data-task-stat]')).toBeNull()
    // The deleted stat's effect is kept for a restore.
    expect((await db.effects.get('e3'))?.deleted_at).toBeNull()
    await view.unmount()
  })

  it('Remove offers Undo inside the dialog', async () => {
    await setGoalsOn(true)
    const energy = await createStat({ title: 'Energy' })
    const id = await createTask({ title: 'Walk' })
    await mutateMany([{ entity: 'effect', entityId: 'e4', patch: { source_kind: 'task', source_id: id, target_kind: 'stat', target_id: energy, trigger: '', amount: 2, position: 1, created_at: 1, deleted_at: null } }])
    const view = await open(id)
    await waitFor(() => !!line(), 'the line')
    await click(line()!.querySelector<HTMLElement>('[data-part-id], button')!)
    await waitFor(() => !!dialog('effects')?.querySelector('[data-task-stat="e4"]'), 'the effect row')
    await click(dialog('effects')!.querySelector<HTMLButtonElement>('[data-task-stat="e4"] button[aria-label^="Remove"]')!)
    await waitFor(() => !!dialog('effects')?.querySelector('[data-task-stat-undo]'), 'Undo in the dialog')
    await click(dialog('effects')!.querySelector<HTMLButtonElement>('[data-task-stat-undo]')!)
    await waitFor(async () => (await db.effects.get('e4'))?.deleted_at === null && !!dialog('effects')?.querySelector('[data-task-stat="e4"]'), 'restored')
    // Focus stays in the dialog, on the stat picker.
    await waitFor(() => document.activeElement === dialog('effects')?.querySelector('[data-task-stat-pick]'), 'focus on the picker')
    await view.unmount()
  })

  it('closing Effects after removing its only stat puts focus on Add', async () => {
    await setGoalsOn(true)
    const energy = await createStat({ title: 'Energy' })
    const id = await createTask({ title: 'Walk' })
    await mutateMany([{ entity: 'effect', entityId: 'e5', patch: { source_kind: 'task', source_id: id, target_kind: 'stat', target_id: energy, trigger: '', amount: 2, position: 1, created_at: 1, deleted_at: null } }])
    const view = await open(id)
    await waitFor(() => !!line(), 'the line')
    const opener = line()!.querySelector<HTMLElement>('[data-part-id], button')!
    opener.focus()
    await click(opener)
    await waitFor(() => !!dialog('effects')?.querySelector('[data-task-stat="e5"]'), 'the effect row')
    await click(dialog('effects')!.querySelector<HTMLButtonElement>('[data-task-stat="e5"] button[aria-label^="Remove"]')!)
    await waitFor(() => !line(), 'the line goes')
    await key(document.activeElement ?? document.body, 'Escape')
    await waitFor(() => !dialog('effects'), 'closed')
    await waitFor(() => document.activeElement === document.querySelector('[data-add-property] button[aria-haspopup]'), 'focus on Add')
    await view.unmount()
  })

  it('a points edit saves on blur and on Enter, the Effects line follows, and zero or text puts the points back', async () => {
    await setGoalsOn(true)
    const energy = await createStat({ title: 'Energy' })
    const id = await createTask({ title: 'Walk' })
    await mutateMany([{ entity: 'effect', entityId: 'e7', patch: { source_kind: 'task', source_id: id, target_kind: 'stat', target_id: energy, trigger: '', amount: 5, cap: null, position: 1, created_at: 1, deleted_at: null } }])
    const view = await open(id)
    await waitFor(() => !!line(), 'the line')
    await click(line()!.querySelector<HTMLElement>('[data-part-id], button')!)
    const points = () => dialog('effects')?.querySelector<HTMLInputElement>('[data-task-stat-points="e7"]') ?? null
    await waitFor(() => !!points(), 'the points field')
    const amount = async () => (await db.effects.get('e7'))?.amount
    // Blur saves.
    points()!.focus()
    await type(points()!, '-2')
    await act(async () => { points()!.blur() })
    await waitFor(async () => (await amount()) === -2, 'saved on blur')
    await waitFor(() => visibleText(line()!).includes('−2 Energy') || visibleText(line()!).includes('-2 Energy'), 'the line follows')
    // Enter saves.
    points()!.focus()
    await type(points()!, '7')
    await key(points()!, 'Enter')
    await waitFor(async () => (await amount()) === 7, 'saved on Enter')
    // Zero and text are not points: the field shows the saved points again.
    for (const bad of ['0', 'abc']) {
      await type(points()!, bad)
      await key(points()!, 'Enter')
      await flush()
      expect(points()!.value).toBe('7')
      expect(await amount()).toBe(7)
    }
    await view.unmount()
  })

  it('a points edit: Enter keeps focus in the field, Escape saves it, and a daily cap shows', async () => {
    await setGoalsOn(true)
    const energy = await createStat({ title: 'Energy' })
    const id = await createTask({ title: 'Walk' })
    await mutateMany([{ entity: 'effect', entityId: 'e6', patch: { source_kind: 'task', source_id: id, target_kind: 'stat', target_id: energy, trigger: '', amount: 5, cap: 2, position: 1, created_at: 1, deleted_at: null } }])
    const view = await open(id)
    await waitFor(() => !!line(), 'the line')
    expect(visibleText(line()!)).toContain('+5 Energy, cap +2')
    await click(line()!.querySelector<HTMLElement>('[data-part-id], button')!)
    const points = () => dialog('effects')?.querySelector<HTMLInputElement>('[data-task-stat-points="e6"]') ?? null
    await waitFor(() => !!points(), 'the points field')
    expect(dialog('effects')!.querySelector('[data-task-stat-cap]')?.textContent).toContain('cap +2')
    points()!.focus()
    await type(points()!, '3')
    await key(points()!, 'Enter')
    await waitFor(async () => (await db.effects.get('e6'))?.amount === 3, 'saved by Enter')
    await flush()
    expect(document.activeElement).toBe(points())
    await type(points()!, '4')
    await key(points()!, 'Escape')
    await waitFor(() => !dialog('effects'), 'closed')
    await waitFor(async () => (await db.effects.get('e6'))?.amount === 4, 'saved by Escape')
    await view.unmount()
  })

  it('under This and following the effects read as text, and Add offers none', async () => {
    await setGoalsOn(true)
    const { render: draw } = await import('../../ui/test-utils')
    const { Facets } = await import('./Facets')
    const energy = await createStat({ title: 'Energy' })
    await createStat({ title: 'Focus' })
    const id = await createTask({ title: 'Run', recurrence: 'every day', due: { date: '2026-10-14' } })
    await mutateMany([{ entity: 'effect', entityId: 'e5', patch: { source_kind: 'task', source_id: id, target_kind: 'stat', target_id: energy, trigger: '', amount: 2, position: 1, created_at: 1, deleted_at: null } }])
    const task = (await db.tasks.get(id))!
    const r = await draw(<Facets task={task} readOnly={false} effectsLocked projects={[]} labelMap={new Map()} childCount={0} />)
    await waitFor(() => !!line() && visibleText(line()!).includes('+2 Energy'), 'the line')
    expect(line()!.querySelector('button[data-part^="effect:"]')).toBeNull()
    await r.unmount()
    // Add offers no Stat while effects are locked (a task without effects would have it).
    const bare = (await db.tasks.get(await createTask({ title: 'Swim', recurrence: 'every day', due: { date: '2026-10-14' } })))!
    const r2 = await draw(<Facets task={bare} readOnly={false} effectsLocked projects={[]} labelMap={new Map()} childCount={0} />)
    await flush()
    await click(r2.container.querySelector<HTMLButtonElement>('[data-add-property] button')!)
    await waitFor(() => document.querySelectorAll('[role="menuitem"]').length > 0, 'the Add menu')
    expect([...document.querySelectorAll('[role="menuitem"]')].some((i) => i.textContent?.includes('Stat') || i.textContent?.includes('Activity'))).toBe(false)
    await r2.unmount()
  })

  it('a viewer sees the effects without a control', async () => {
    const energy = await createStat({ title: 'Energy' })
    await setGoalsOn(true)
    const id = await createTask({ title: 'Shared run' })
    await mutateMany([{ entity: 'effect', entityId: 'e1', patch: { source_kind: 'task', source_id: id, target_kind: 'stat', target_id: energy, trigger: '', amount: -3, position: 1, created_at: 1, deleted_at: null } }])
    const view = await open(id, { readOnly: true })
    await waitFor(() => !!line() && visibleText(line()!).includes('−3 Energy'), 'the Effects line')
    expect(line()!.querySelector('button')).toBeNull()
    await view.unmount()
  })
})
