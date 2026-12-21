// @vitest-environment happy-dom
// Settled here, per day (fork: habits-synced-settle): yesterday's local check-in does not keep
// today's synced one in place, and a zoned habit's key for today counts as today.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { settledHere, touchMark, touchedSince } from '../../lib/habitTouched'
import { resetModuleState } from '../../lib/moduleState'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { render } from '../../ui/test-utils'
import { useSeenOpen } from './DoneToday'

vi.mock('../../lib/habitDay', async (orig) => ({ ...(await orig<typeof import('../../lib/habitDay')>()), habitCheckDay: () => '2026-11-10' }))

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 12, 0))
  resetModuleState()
  await db.delete()
  await db.open()
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

let seen: ReadonlySet<string> = new Set()
function Probe({ today }: { today: string }) {
  seen = useSeenOpen(['walk'], `screen@${today}`)
  return null
}

describe('settled here, per day', () => {
  it('a check-in here yesterday does not keep the habit in place on a new day', async () => {
    const r = await render(<Probe today="2026-11-11" />)
    await act(async () => { await settledHere('walk', async () => ({ entry: {} })) })
    await r.rerender(<Probe today="2026-11-11" />)
    expect(seen.has('walk')).toBe(true)
    await r.rerender(<Probe today="2026-11-12" />)
    await r.rerender(<Probe today="2026-11-12" />)
    expect(seen.has('walk')).toBe(false)
    await r.unmount()
  })

  it("a zoned habit's skip on its key for today counts as settled here", async () => {
    const id = await createTask({ title: 'Stretch', due: { date: '2026-11-10' }, recurrence: 'every day' })
    await updateTask(id, { habit: true })
    const mark = touchMark()
    const { pickDay } = await import('./habitUndo')
    await pickDay(id, '2026-11-10', 'skipped')
    expect(touchedSince(id, mark)).toBe(true)
  })
})
