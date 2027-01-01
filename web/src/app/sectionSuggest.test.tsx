// @vitest-environment happy-dom
// The `/` list of the quick add (OpenSpec change quick-add-section): the target
// project's sections, and Enter writes the token that names the one picked.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { saveQuickAddSettings } from '../lib/nlp/settings'
import { createProject, resetDeviceId } from '../lib/ops'
import { createSection } from '../lib/sections'
import { flush, key, render, type, waitFor } from '../ui/test-utils'
import { QuickAdd } from './QuickAdd'

let n = 0
beforeEach(async () => {
  useDatabase(`section-suggest-${Date.now()}-${n++}`)
  resetDeviceId()
  await db.meta.put({ key: 'userId', value: 'u-ana' })
  saveQuickAddSettings({ enabled: true, languages: null })
})

const field = () => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Add a task"]')!
const listed = () => [...document.querySelectorAll('[data-token-suggestions="section"] [role="option"]')].map((o) => o.textContent?.trim())

describe('section suggestions', () => {
  it('lists the field’s project’s sections after /, and Enter writes the pick', async () => {
    const work = await createProject({ name: 'Work' })
    const home = await createProject({ name: 'Home' })
    await createSection(work, 'Reviews')
    await createSection(work, 'Reading list')
    await createSection(home, 'Garden')
    const projects = [{ id: work, name: 'Work' }, { id: home, name: 'Home' }]
    const r = await render(<QuickAdd layout="line" placeholder="Add a task" projects={projects} projectId={work} labels={[]} onAdd={vi.fn()} />)
    await waitFor(async () => (await db.sections.count()) === 3)
    await type(field(), 'Slides /re')
    await waitFor(() => listed().length === 2, 'the sections')
    expect(listed()).toEqual(['Reading list', 'Reviews'])
    await key(field(), 'ArrowDown')
    await key(field(), 'Enter')
    await waitFor(() => field().value.trim() === 'Slides /Reviews', 'the section written')
    await r.unmount()
  })

  it('offers nothing where the line has no project', async () => {
    const home = await createProject({ name: 'Home' })
    await createSection(home, 'Garden')
    const r = await render(<QuickAdd layout="line" placeholder="Add a task" projects={[{ id: home, name: 'Home' }]} labels={[]} onAdd={vi.fn()} />)
    await type(field(), 'Buy milk /g')
    await flush()
    expect(document.querySelector('[data-token-suggestions="section"]')).toBeNull()
    await r.unmount()
  })
})
