// @vitest-environment happy-dom
// Workspace on rows (OpenSpec change row-workspace-chip): a saved view's Show on rows
// offers Workspace with several workspaces, off by default; turned on, each row shows
// its task's workspace and the view stores `+workspace`.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { createProject, createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { createView, updateView } from '../../lib/views'
import { switchTo } from '../../lib/workspaces'
import type { Workspace } from '../../lib/types'
import { click, render, waitFor } from '../../ui/test-utils'
import { SavedViewRoute } from '../SavedViewView'
import { FilterView } from '../FilterView'

let n = 0
beforeEach(() => {
  useDatabase(`row-workspace-${Date.now()}-${n++}`)
  resetDeviceId()
  localStorage.clear()
  history.replaceState(null, '', '/')
})

const ws = (id: string, name: string, def: boolean): Workspace => ({ id, name, icon: '', color: '', default: def, role: 'owner', ownerId: 'u1' })
const panel = () => document.querySelector('[data-display-panel]') as HTMLElement | null
const chips = (root: ParentNode) => [...root.querySelectorAll('[data-task-id] [data-row-workspace]')].map((x) => x.textContent?.trim())

describe('Workspace on rows', () => {
  it('shows the current workspace on a local habit when enabled in a draft', async () => {
    await db.workspaces.bulkPut([ws('w-home', 'Home', true), ws('w-work', 'Work', false)])
    await switchTo('w-work')
    const habit = await createTask({ title: 'Stretch', due: { date: '2026-12-09' }, recurrence: 'every day' })
    await updateTask(habit, { habit: true })
    const r = await render(<FilterView initialQuery="(workspace: Home | workspace: Work) & habit" />)
    try {
      await waitFor(() => !!r.container.querySelector(`[data-task-id="${habit}"] [data-entry-check]`))
      expect(chips(r.container)).toEqual([])
      await click(r.container.querySelector('[data-display-trigger]')!)
      await waitFor(() => !!panel()?.querySelector('[data-prop="workspace"]'))
      await click(panel()!.querySelector('[data-prop="workspace"]')!)
      await waitFor(() => chips(r.container).includes('Work'))
    } finally { await r.unmount() }
  })

  it('shows the local habit’s workspace but not its hidden project or estimate', async () => {
    await db.workspaces.bulkPut([ws('w-home', 'Home', true), ws('w-work', 'Work', false)])
    await switchTo('w-work')
    const project = await createProject({ name: 'Office' })
    const habit = await createTask({ title: 'Stretch', project_id: project, estimate_minutes: 15, due: { date: '2026-12-09' }, recurrence: 'every day' })
    await updateTask(habit, { habit: true })
    const id = await createView({ name: 'Both', query: '(workspace: Home | workspace: Work) & habit', group_by: 'none', hidden_props: ['project', 'estimate', '+workspace'] })
    const r = await render(<SavedViewRoute id={id} />)
    try {
      const row = () => r.container.querySelector(`[data-task-id="${habit}"]`)
      await waitFor(() => !!row()?.querySelector('[data-entry-check]'))
      expect(chips(r.container)).toEqual(['Work'])
      expect(row()?.textContent).not.toContain('Office')
      expect(row()?.querySelector('[data-estimate], [data-fact="estimate"]')).toBeNull()
      await updateView(id, { hidden_props: [] })
      await waitFor(() => !!row()?.querySelector('[data-estimate], [data-fact="estimate"]'))
      expect(row()?.textContent).toContain('Office')
      expect(chips(r.container)).toEqual([])
    } finally { await r.unmount() }
  })

  it('offers habit controls only where the current workspace can open the habit', async () => {
    await db.workspaces.bulkPut([ws('w-home', 'Home', true), ws('w-work', 'Work', false)])
    const ids: string[] = []
    for (const workspace of ['w-home', 'w-work']) {
      await switchTo(workspace)
      const id = await createTask({ title: 'Stretch', due: { date: '2026-12-09' }, recurrence: 'every day' })
      await updateTask(id, { habit: true })
      ids.push(id)
    }
    const id = await createView({ name: 'Both', query: '(workspace: Home | workspace: Work) & habit', group_by: 'none' })
    const r = await render(<SavedViewRoute id={id} />)
    await waitFor(() => !!r.container.querySelector(`[data-task-id="${ids[1]}"] [data-entry-check]`))
    expect(r.container.querySelector(`[data-task-id="${ids[0]}"] [data-row-open]`)).not.toBeNull()
    expect(r.container.querySelector(`[data-task-id="${ids[0]}"] [data-entry-check]`)).toBeNull()
    await r.unmount()
  })

  it('is off by default, and turned on shows each task\'s workspace on a view across workspaces', async () => {
    await db.workspaces.bulkPut([ws('w-home', 'Home', true), ws('w-work', 'Work', false)])
    await switchTo('w-home')
    await createTask({ title: 'Water the plants', priority: 1 })
    await switchTo('w-work')
    await createTask({ title: 'Send the invoice', priority: 1 })
    const id = await createView({ name: 'Urgent', query: '(workspace: Home | workspace: Work) & p1', group_by: 'none' })
    const r = await render(<SavedViewRoute id={id} />)
    await waitFor(() => r.container.querySelectorAll('[data-task-id]').length === 2, 'both matches')
    expect(chips(r.container)).toEqual([])

    await click(r.container.querySelector('[data-display-trigger]') as HTMLButtonElement)
    await waitFor(() => !!panel()?.querySelector('[data-prop="workspace"]'), 'the Workspace toggle')
    const toggle = panel()!.querySelector('[data-prop="workspace"]') as HTMLButtonElement
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    await click(toggle)
    await waitFor(async () => (await db.views.get(id))?.hidden_props?.join() === '+workspace', 'the stored choice')
    await waitFor(() => chips(r.container).sort().join() === 'Home,Work', 'the workspace on each row')

    await click(panel()!.querySelector('[data-prop="workspace"]') as HTMLButtonElement)
    await waitFor(() => chips(r.container).length === 0, 'the chips gone')
    expect((await db.views.get(id))?.hidden_props).toEqual([])
    await r.unmount()
  })

  it('is not offered with one workspace', async () => {
    await createTask({ title: 'Water the plants', priority: 1 })
    const id = await createView({ name: 'Urgent', query: 'p1', group_by: 'none' })
    const r = await render(<SavedViewRoute id={id} />)
    await waitFor(() => r.container.querySelectorAll('[data-task-id]').length === 1, 'the match')
    await click(r.container.querySelector('[data-display-trigger]') as HTMLButtonElement)
    await waitFor(() => !!panel()?.querySelector('[data-prop="date"]'), 'the panel')
    expect(panel()!.querySelector('[data-prop="workspace"]')).toBeNull()
    await r.unmount()
  })
})
