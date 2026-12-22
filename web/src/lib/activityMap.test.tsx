// @vitest-environment happy-dom
// The activity map quick add and the planning list read (fork: plan-activities): derived from the
// shared task snapshot, so callers add no table scan of their own, and a write to another task keeps it.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import { useActivityMap } from './activityMap'
import { createTask, resetDeviceId } from './ops'
import { createActivity } from './activityActions'
import { render, waitFor } from '../ui/test-utils'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})

describe('useActivityMap', () => {
  it('lists the activities from the shared snapshot, scans no table, and keeps its map across other writes', async () => {
    const walk = await createActivity({ title: 'Walk', unit: '', serving: 1 } as never)
    const seen: ReadonlyMap<string, unknown>[] = []
    const Probe = () => { seen.push(useActivityMap()); return null }
    const scan = vi.spyOn(db.tasks, 'filter')
    try {
      const r = await render(<><Probe /><Probe /></>)
      await waitFor(() => seen.at(-1)?.has(walk) === true, 'the activity')
      const map = seen.at(-1)
      await createTask({ title: 'Buy milk' })
      await waitFor(() => seen.length > 4, 'a render after the write')
      expect(seen.at(-1)).toBe(map)
      expect(scan).not.toHaveBeenCalled()
      await r.unmount()
    } finally { scan.mockRestore() }
  })
})
