// @vitest-environment happy-dom
// Flowtime after the last task of today's focus (focus-phone-flowtime D2): Complete opens the
// picker with the count still running; a pick carries the running session on and completes
// the task, closing the picker ends the session with the done state and completes it, a
// session another device moved meanwhile is left alone, and Pomodoro still ends at once.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { FOCUS_DEFAULTS, type FocusPrefs } from '../../lib/focus/prefs'
import { leaveSession, startSession } from '../../lib/focus/session'
import { readFocus } from '../../lib/focus/state'
import { isRunning } from '../../lib/focus/timer'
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

const running = async (taskId: string) => (await db.timeEntries.where('task_id').equals(taskId).toArray()).filter((e) => e.ended_at === null).length

describe('Flowtime after the last task of today’s focus', () => {
  it('keeps counting while the picker is open; a pick carries the running session on and completes the task', async () => {
    const { id, r } = await focusing('flowtime')
    await click(document.querySelector<HTMLElement>('[data-focus-complete]')!)
    await waitFor(() => !!picker(), 'the picker')
    // Minutes later the session still runs on the task, its entry open: nothing stopped it.
    vi.setSystemTime(T0 + 45 * MIN)
    await flush()
    expect(isRunning(await readFocus())).toBe(true)
    expect(await running(id)).toBe(1)
    expect(await done(id)).toBe(false)
    const anna = [...picker()!.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes('Email Anna'))!
    await click(anna)
    await waitFor(async () => await done(id), 'the task completed')
    const s = await readFocus()
    expect(s!.taskId).not.toBe(id)
    expect(s!.startedAt).toBe(T0)
    expect(isRunning(s)).toBe(true)
    expect(await running(id)).toBe(0)
    expect(await running(s!.taskId)).toBe(1)
    expect(picker()).toBeUndefined()
    await r.unmount()
  })

  it('closing the picker ends the session with the done state and completes the task', async () => {
    const { id, r } = await focusing('flowtime')
    await click(document.querySelector<HTMLElement>('[data-focus-complete]')!)
    await waitFor(() => !!picker(), 'the picker')
    await click(picker()!.querySelector<HTMLElement>('button[aria-label="Close"]')!)
    await waitFor(async () => (await readFocus())?.phase === 'done' && (await done(id)), 'the done state')
    expect(await readFocus()).toMatchObject({ taskId: id, ended: { kind: 'complete' } })
    await r.unmount()
  })

  it('leaves alone a session another device moved while the picker was open', async () => {
    const { id, r } = await focusing('flowtime')
    const other = (await db.tasks.toArray()).find((x) => x.title === 'Email Anna')!.id
    await click(document.querySelector<HTMLElement>('[data-focus-complete]')!)
    await waitFor(() => !!picker(), 'the picker')
    await leaveSession(other, { ...FOCUS_DEFAULTS, mode: 'flowtime' })
    await click(picker()!.querySelector<HTMLElement>('button[aria-label="Close"]')!)
    await waitFor(async () => await done(id), 'the task completed')
    expect(await readFocus()).toMatchObject({ taskId: other, phase: 'work' })
    expect(isRunning(await readFocus())).toBe(true)
    await r.unmount()
  })

  it('does not complete again a task completed elsewhere while the picker was open', async () => {
    const { id, r } = await focusing('flowtime')
    await click(document.querySelector<HTMLElement>('[data-focus-complete]')!)
    await waitFor(() => !!picker(), 'the picker')
    const at = T0 + 41 * MIN
    await mutate('task', id, { completed_at: at })
    await click(picker()!.querySelector<HTMLElement>('button[aria-label="Close"]')!)
    await waitFor(() => !picker(), 'the picker closes')
    await flush()
    // Completing it again would have reopened it (a batch of completed tasks reopens).
    expect((await db.tasks.get(id))!.completed_at).toBe(at)
    await r.unmount()
  })

  it('offers neither the task nor the subtasks its completion closes', async () => {
    const { id, r } = await focusing('flowtime')
    await createTask({ title: 'Draft the summary', parent_id: id })
    await click(document.querySelector<HTMLElement>('[data-focus-complete]')!)
    await waitFor(() => !!picker(), 'the picker')
    const names = [...picker()!.querySelectorAll<HTMLElement>('[role="option"]')].map((o) => o.textContent ?? '')
    expect(names.some((n) => n.includes('Email Anna'))).toBe(true)
    expect(names.some((n) => n.includes('Write the report') || n.includes('Draft the summary'))).toBe(false)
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
