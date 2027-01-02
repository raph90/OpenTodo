// @vitest-environment happy-dom
// A note line turned into a task keeps the section its `/name` names (quick-add-section, PR 211 review).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { saveQuickAddSettings } from './nlp/settings'
import { lineInputs } from './noteTasks'
import { createProject, resetDeviceId } from './ops'
import { createSection } from './sections'

let n = 0
beforeEach(async () => {
  useDatabase(`note-tasks-section-${Date.now()}-${n++}`)
  resetDeviceId()
  await db.meta.put({ key: 'userId', value: 'u-ana' })
  saveQuickAddSettings({ enabled: true, languages: null })
})

describe('note lines to tasks', () => {
  it('carry the section of the line’s #project', async () => {
    const home = await createProject({ name: 'Home' })
    const garden = await createSection(home, 'Garden')
    const [x] = await lineInputs(['#home Rake leaves /garden'])
    expect(x).toMatchObject({ title: 'Rake leaves', project_id: home, section_id: garden })
  })
})
