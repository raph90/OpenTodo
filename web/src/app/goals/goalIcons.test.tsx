// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { createGoal, updateGoal } from '../../lib/goalActions'
import { setGoalsOn } from '../../lib/goalPrefs'
import { resetDeviceId } from '../../lib/ops'
import { PhonePageHeader } from '../../phone/components/PhonePageHeader'
import { PageHeaderDrawContext } from '../../ui/patterns/PageHeader'
import { click, render, type, waitFor } from '../../ui/test-utils'
import { GoalForm } from './GoalForm'
import { GoalPage } from './GoalPage'
import GoalsScreen from './GoalsScreen'
import { GoalsSidebar } from './GoalsSidebar'
import { GoalTrackerStrip } from './GoalTrackers'

const today = '2026-03-04'
const q = (selector: string) => document.querySelector<HTMLElement>(selector)

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  await setGoalsOn(true)
})
afterEach(() => { vi.unstubAllGlobals() })

it('saves, replaces and clears an icon only on submit', async () => {
  async function edit(choice: string, cancel = false) {
    const [goal] = await db.goals.toArray()
    const close = vi.fn()
    const r = await render(<GoalForm goal={goal} goals={[]} today={today} onClose={close} />)
    if (!goal) await type(document.querySelector<HTMLInputElement>('[data-goal-title]')!, 'Work')
    await click(q('[aria-label="Choose icon"]')!)
    await waitFor(() => !!q('[data-icon-option="briefcase"]'), 'icon catalogue')
    expect(q('[data-icon-option][aria-selected="true"]')?.dataset.iconOption).toBe(goal?.icon ?? 'none')
    await click(q(`[data-icon-option="${choice}"]`)!)
    if (cancel) await click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Cancel')!)
    else await click(q('[data-goal-save]')!)
    await waitFor(() => close.mock.calls.length > 0, 'close form')
    await r.unmount()
    return (await db.goals.toArray())[0].icon
  }
  expect(await edit('briefcase')).toBe('briefcase')
  expect(await edit('paw-print', true)).toBe('briefcase')
  expect(await edit('paw-print')).toBe('paw-print')
  expect(await edit('none')).toBeNull()
})

it('defaults only a new goal to today and saves today for a previously undated goal', async () => {
  const start = () => document.querySelector<HTMLInputElement>('[data-goal-start]')!
  const close = vi.fn()
  const fresh = await render(<GoalForm goals={[]} today={today} onClose={close} />)
  expect(start().value).toBe(today)
  await fresh.unmount()
  const id = await createGoal({ title: 'Work', start_date: null, target_date: null })
  await render(<GoalForm goal={await db.goals.get(id)} goals={[]} today={today} onClose={close} />)
  expect(start().value).toBe('')
  await type(start(), today)
  await click(q('[data-goal-save]')!)
  await waitFor(() => close.mock.calls.length > 0, 'save date')
  expect((await db.goals.get(id))?.start_date).toBe(today)
})

it.each([
  { metric_kind: '' },
  { metric_kind: 'running_average' },
  { metric_kind: 'average', metric_source: 'activities', metric_group: 'day', metric_fill: null },
])('saves only the icon when a synced rename reaches the open form (metric: $metric_kind)', async (metric) => {
  const id = await createGoal({ title: 'Work', start_date: null, target_date: null, ...metric })
  const close = vi.fn()
  const form = async () => <GoalForm goal={await db.goals.get(id)} goals={[]} today={today} onClose={close} />
  const r = await render(await form())
  await click(q('[aria-label="Choose icon"]')!)
  await waitFor(() => !!q('[data-icon-option="briefcase"]'), 'icon catalogue')
  await click(q('[data-icon-option="briefcase"]')!)
  await updateGoal(id, { title: 'New job', pinned_to_today: true })
  await r.rerender(await form())
  await click(q('[data-goal-save]')!)
  await waitFor(() => close.mock.calls.length > 0, 'save icon')
  expect(await db.goals.get(id)).toMatchObject({ title: 'New job', pinned_to_today: true, start_date: null, ...metric, icon: 'briefcase' })
})

it('does not overwrite a synced icon when only the title changes', async () => {
  const id = await createGoal({ title: 'Work', icon: 'briefcase', start_date: today, target_date: null })
  const close = vi.fn()
  await render(<GoalForm goal={await db.goals.get(id)} goals={[]} today={today} onClose={close} />)
  await updateGoal(id, { icon: 'paw-print' })
  await type(document.querySelector<HTMLInputElement>('[data-goal-title]')!, 'Walk')
  await click(q('[data-goal-save]')!)
  await waitFor(() => close.mock.calls.length > 0, 'save title')
  expect(await db.goals.get(id)).toMatchObject({ title: 'Walk', icon: 'paw-print' })
})

it('keeps a long phone heading separate from its icon and shows its text after scrolling', async () => {
  const title = 'Walk to work every weekday throughout the spring and summer'
  const id = await createGoal({ title, icon: 'briefcase', start_date: today, target_date: null })
  let scrollPast: (() => void) | undefined
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private notify: (entries: { isIntersecting: boolean }[]) => void) {}
    observe(el: Element) {
      if (el.closest('[data-phone-head]')) scrollPast = () => this.notify([{ isIntersecting: false }])
    }
    disconnect() {}
  })
  await render(<PageHeaderDrawContext value={(props) => <PhonePageHeader {...props} onMenu={() => {}} />}>
    <GoalPage id={id} />
  </PageHeaderDrawContext>)
  await waitFor(() => !!q('[data-phone-head] [data-icon="briefcase"]') && !!scrollPast, 'phone heading')
  expect(q('[data-phone-head] h1')?.firstChild?.nodeValue).toBe(title)
  await act(() => scrollPast!())
  expect(q('[data-phone-header][data-titled] p')?.textContent).toBe(title)
})

it('keeps the chosen icon beside the title and leaves progress visible', async () => {
  localStorage.setItem('ot.goals.tab', 'goals')
  const id = await createGoal({ title: 'Work', icon: 'briefcase', pinned_to_today: true, start_date: today, target_date: null })
  const plain = await createGoal({ title: 'Home', start_date: today, target_date: null })
  const r = await render(<><GoalsScreen /><GoalsSidebar route={{ view: 'goals' }} collapsed={false} /><GoalTrackerStrip scope="today" today={today} /><GoalPage id={id} /></>)
  for (const selector of [`[data-goals-list] [data-goal-row="${id}"]`, `[data-space-goal="${id}"]`, '[data-goal-tracker]', '[data-goal-page]']) {
    await waitFor(() => !!q(`${selector} [data-icon="briefcase"]`), selector)
    expect(q(selector)?.textContent).toContain('Work')
    expect(q(selector)?.textContent).toContain('%')
  }
  const home = q(`[data-space-goal="${plain}"]`)
  expect(home?.textContent).toContain('Home')
  expect(home?.textContent).toContain('%')
  expect(home?.querySelector('svg')).toBeNull()
  await r.unmount()
  await updateGoal(id, { done_at: Date.now() })
  await render(<GoalsScreen />)
  await waitFor(() => !!q('[data-group-toggle]'), 'completed goals')
  await click(q('[data-group-toggle]')!)
  expect(q('[aria-label="Completed"] [data-icon="briefcase"]')).not.toBeNull()
})
