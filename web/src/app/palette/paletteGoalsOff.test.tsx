// @vitest-environment happy-dom
// With Goals off, the bar reads no goal and no goal link at all (PR 226 review).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setGoalsOn } from '../../lib/goalPrefs'
import { render, waitFor } from '../../ui/test-utils'
import { usePaletteEntities } from './usePaletteEntities'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  localStorage.clear()
})
afterEach(() => { vi.restoreAllMocks() })

function Probe({ onEntries }: { onEntries: (n: number) => void }) {
  onEntries(usePaletteEntities(null, '2026-01-14', [], [], [], [], false).length)
  return null
}

it('reads no goal or link while Goals is off, and reads them once it is on', async () => {
  await setGoalsOn(false)
  const goals = vi.spyOn(db.goals, 'toArray')
  const links = vi.spyOn(db.goalLinks, 'toArray')
  let renders = 0
  const page = await render(<Probe onEntries={() => { renders++ }} />)
  await waitFor(() => renders > 1, 'rendered')
  expect(goals).not.toHaveBeenCalled()
  expect(links).not.toHaveBeenCalled()
  await setGoalsOn(true)
  await waitFor(() => goals.mock.calls.length > 0 && links.mock.calls.length > 0, 'read once on')
  await page.unmount()
})
