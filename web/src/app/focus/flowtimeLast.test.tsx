// @vitest-environment happy-dom
// Flowtime after the last task of today's focus (focus-phone-flowtime D2): completing it
// keeps the count running and opens the picker; a pick carries the session, closing the
// picker ends it with the done state, and Pomodoro still ends at once.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { FOCUS_DEFAULTS, type FocusPrefs } from '../../lib/focus/prefs'
import { startSession } from '../../lib/focus/session'
import { readFocus } from '../../lib/focus/state'
import { createTask, mutate, resetDeviceId } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import type { User } from '../../lib/types'
import { click, flush, render, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { navigate } from '../router'
import { Shell } from '../Shell'

vi.mock('../../lib/focus/noise', () => ({ setSessionNoise: async () => {} }))

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const T0 = new Date(2026, 9, 14, 9, 0).getTime()
const MIN = 60_000

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(T0)
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  await setCurrentUserId('u1')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

async function focusing(mode: FocusPrefs['mode']) {
  await mutate('user_prefs', 'me', { focus_mode: mode })
  const id = await createTask({ title: 'Write the report' })
  await createTask({ title: 'Email Anna' })
  await startSession(id, { ...FOCUS_DEFAULTS, mode }, T0)
  vi.setSystemTime(T0 + 40 * MIN)
  navigate({ view: 'focus', id }, { replace: true })
  const r = await render(<Shell user={user} onLogout={() => {}} />)
  await waitFor(() => !!document.querySelector('[data-focus-complete]'), 'the Focus screen')
  return { id, r }
}
const picker = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find((d) => d.textContent?.includes('Choose a task'))
const done = async (id: string) => !!(await db.tasks.get(id))?.completed_at

describe('Flowtime after the last task of today’s focus', () => {
  it('keeps counting and opens the picker; a pick carries the session', async () => {
    const { id, r } = await focusing('flowtime')
    await click(document.querySelector<HTMLElement>('[data-focus-complete]')!)
    await waitFor(() => !!picker(), 'the picker')
    expect(await done(id)).toBe(true)
    // A beat later the session still runs on the completed task: nothing ended it.
    await flush()
    expect(await readFocus()).toMatchObject({ taskId: id, mode: 'flowtime', phase: 'work' })
    const anna = [...picker()!.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes('Email Anna'))!
    await click(anna)
    await waitFor(async () => (await readFocus())?.taskId !== id, 'the session moves to Email Anna')
    expect(picker()).toBeUndefined()
    const s = await readFocus()
    expect(s).toMatchObject({ mode: 'flowtime', phase: 'work' })
    expect(s!.taskId).not.toBe(id)
    expect(s!.startedAt).toBe(T0)
    await r.unmount()
  })

  it('closing the picker ends the session with the done state', async () => {
    const { id, r } = await focusing('flowtime')
    await click(document.querySelector<HTMLElement>('[data-focus-complete]')!)
    await waitFor(() => !!picker(), 'the picker')
    await click(picker()!.querySelector<HTMLElement>('button[aria-label="Close"]')!)
    await waitFor(async () => (await readFocus())?.phase === 'done', 'the done state')
    expect(await readFocus()).toMatchObject({ taskId: id, ended: { kind: 'complete' } })
    await r.unmount()
  })

  it('Pomodoro still ends at once, with no picker', async () => {
    const { r } = await focusing('pomodoro')
    await click(document.querySelector<HTMLElement>('[data-focus-complete]')!)
    await waitFor(async () => (await readFocus())?.phase === 'done', 'the done state')
    expect(picker()).toBeUndefined()
    await r.unmount()
  })
})
