// @vitest-environment happy-dom
// The Stats tab, a stat's page and stats in the activity effects editor (OpenSpec change stats, 3.1-3.4).
import 'fake-indexeddb/auto'
import { userEvent, within } from 'storybook/test'
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createActivity, logActivity } from '../../lib/activityActions'
import { db } from '../../lib/db'
import { occurrenceId } from '../../lib/ids'
import { addDaysISO, setDateTime } from '../../lib/dates'
import { setGoalsOn } from '../../lib/goalPrefs'
import { createGoal, setGoalLink } from '../../lib/goalActions'
import * as goalActions from '../../lib/goalActions'
import { setHabitsOn } from '../../lib/habitPrefs'
import { loadHelp } from '../../lib/help'
import { useHelpRequest } from '../../lib/helpRequest'
import { mutate, mutateMany, resetDeviceId } from '../../lib/ops'
import { platform } from '../../lib/platform'
import { createMeasure, recordReading } from '../../lib/measureActions'
import { addStatEffect, addStatMember, createStat } from '../../lib/statActions'
import { changeText } from './StatsTab'
import * as stats from '../../lib/statViews'
import { click, key, render, type, waitFor } from '../../ui/test-utils'
import HabitsScreen from '../habits/HabitsScreen'
import { ACTION_TOAST_MS, bulkToast } from '../bulk/toastStore'
import { navigate, parseRoute, useRoute } from '../router'
import { FeaturesSettings } from '../FeaturesSettings'
import GoalsScreen from './GoalsScreen'
import { selectGoalsTab } from './goalsTabs'
import { GoalTrackerStrip } from './GoalTrackers'
import { storedPeriod } from './MeasuresTab'
import { StatForm } from './StatForm'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 1, 1, 12, 0)) // Sunday 1 February 2026
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  await setGoalsOn(true)
  await setHabitsOn(true)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const choose = async (sel: string, value: string) => {
  const el = q<HTMLSelectElement>(sel)!
  el.value = value
  el.dispatchEvent(new Event('change', { bubbles: true }))
  await waitFor(() => el.value === value, sel)
}
const jan = (day: number) => new Date(2026, 0, day, 12, 0).getTime()
const openEffects = async () => {
  await waitFor(() => !!q('[data-stat-page]'), 'stat page')
  const button = within(document.body).getByRole('button', { name: 'Effects' })
  await click(button)
  const dialog = within(document.body).getByRole('dialog', { name: 'Effects' })
  expect(dialog.querySelector('[data-stat-effects]')).not.toBeNull()
  return button
}
const searchSource = async (text: string) => {
  await click(q('[data-effect-source]')!)
  const field = q<HTMLInputElement>('input[role="combobox"][aria-label="Source"]')
  expect(field).not.toBeNull()
  await type(field!, text)
  return field!
}

it.each(['goal', 'measure', 'disabled list', 'disabled stat'])('skips stat history on %s even when Stats is the default', async (page) => {
  const stat = await createStat({ title: 'Focus' })
  if (page.startsWith('disabled')) await setGoalsOn(false)
  const id = page === 'goal' ? await createGoal({ title: 'Read', start_date: null, target_date: null }) : undefined
  const measure = page === 'measure' ? await createMeasure({ title: 'Pages', kind: 'read', unit: '', format: 'number', places: 0, direction: 'up' }) : undefined
  const views = vi.spyOn(stats, 'statViews')
  const r = await render(<GoalsScreen id={id} measure={measure} stat={page === 'disabled stat' ? stat : undefined} />)
  await waitFor(() => !!q(id ? '[data-goal-page]' : measure ? '[data-measure-page]' : '[data-goals-off]'), page)
  await r.unmount()
  expect(views).not.toHaveBeenCalled()
})

it('explains a first weekly activity reading with no point change', async () => {
  const id = await createActivity({ title: 'Sugar', unit: 'occasions', serving: 1 })
  await logActivity(id, { add: 2 })
  await logActivity(id, { add: 5 }, { date: '2026-01-31' })
  await mutateMany([
    { entity: 'task', entityId: 'confirm', patch: { title: 'Log', habit: true, recurrence: 'every day', due: { date: '2026-02-02' } } },
    { entity: 'task', entityId: occurrenceId('confirm', '2026-02-01'), patch: { series_id: 'confirm', due: { date: '2026-02-01' }, completed_at: Date.now() } },
  ])
  const stat = await createStat({ title: 'Sugar', kind: 'measured', activity_id: id, confirmation_habit_id: 'confirm', window_days: 14, rate_period: 'week', zero: 6, hundred: 3 })
  const page = await render(<GoalsScreen tab="stats" stat={stat} />)
  await waitFor(() => !!q('[data-stat-coverage]'), 'weekly rate')
  const breakdown = q('[data-stat-period-breakdown]')!
  expect(breakdown.textContent).toContain('2 occasions')
  expect(breakdown.textContent).toContain('1 of 14 days counted')
  expect(breakdown.textContent).toContain('14 occasions per week')
  expect(breakdown.textContent).toContain('Score: 0')
  expect(breakdown.querySelector('[data-reading-date="2026-01-31"]')?.textContent).toContain('Not counted')
  await page.unmount()
})

it('saves a rolling activity stat and shows its coverage', async () => {
  const veg = await createActivity({ title: 'Veg', unit: 'servings', serving: 1 })
  await logActivity(veg)
  const list = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => !!q('[data-new-stat]'), 'new stat')
  await click(q('[data-new-stat]')!)
  await click(q('[data-segment="measured"]')!)
  await type(q<HTMLInputElement>('[data-stat-title]')!, 'Veg rate')
  await choose('[data-stat-measure]', `activity:${veg}`)
  await type(q<HTMLInputElement>('[data-stat-zero]')!, '0')
  await type(q<HTMLInputElement>('[data-stat-hundred]')!, '3')
  await choose('[data-stat-rate]', 'week')
  await click(q('[data-stat-save]')!)
  await waitFor(() => !q('[data-stat-form]'), 'saved')
  const [stat] = await db.stats.toArray()
  expect(stat).toMatchObject({ activity_id: veg, rate_period: 'week', window_days: 14 })
  await list.unmount()
  const page = await render(<GoalsScreen tab="stats" stat={stat.id} />)
  await waitFor(() => !!q('[data-stat-coverage]'), 'coverage')
  expect(q('[data-stat-coverage]')!.textContent).toContain('14 of 14')
  await page.unmount()
  const sources = { tasks: await db.tasks.toArray(), measures: [], labels: [], projects: [] }
  const edit = await render(<StatForm stat={stat} sources={sources} onClose={() => {}} />)
  expect(q<HTMLSelectElement>('[data-stat-rate]')!.value).toBe('week')
  const days = within(document.body).getByRole('spinbutton', { name: 'Last days' })
  days.focus()
  await act(async () => userEvent.keyboard('{Control>}a{/Control}7{Enter}'))
  await waitFor(async () => (await db.stats.get(stat.id))?.window_days === 7, 'keyboard edit')
  await edit.unmount()
})

it('saves focused Points on Escape without adding a draft effect', async () => {
  const stat = await createStat({ title: 'Nutrition' })
  const salad = await createActivity({ title: 'Salad', unit: '', serving: 1 })
  const effect = await addStatEffect(stat, { kind: 'activity', id: salad }, { trigger: '', amount: 2 })
  const r = await render(<GoalsScreen tab="stats" stat={stat} />)
  const button = await openEffects()
  await searchSource('Salad')
  await click(q('[role="option"]')!)
  await type(q<HTMLInputElement>('[data-effect-new-amount]')!, '3')
  const points = q<HTMLInputElement>(`[data-effect-amount="${effect}"]`)!
  points.focus()
  await type(points, '5')
  expect(document.activeElement).toBe(points)
  await key(points, 'Escape')
  await waitFor(() => document.activeElement === button, 'focus on Effects')
  await waitFor(async () => (await db.effects.get(effect))?.amount === 5, 'saved points')
  await openEffects()
  expect(q<HTMLInputElement>('[data-effect-new-amount]')!.value).toBe('')
  expect(await db.effects.count()).toBe(1)
  await r.unmount()
})

it('names the kind of each source when a project and task share a title', async () => {
  const stat = await createStat({ title: 'Focus' })
  await mutate('project', 'project-renewal', { name: 'Renewal', created_at: jan(1) })
  await mutate('task', 'task-renewal', { title: 'Renewal', created_at: jan(1) })
  const r = await render(<GoalsScreen tab="stats" stat={stat} />)
  await openEffects()
  const field = await searchSource('')
  const list = within(q('[role="listbox"]')!)
  const expectBothKinds = () => {
    expect(list.queryByRole('option', { name: /Renewal.*Project/i })).not.toBeNull()
    expect(list.queryByRole('option', { name: /Renewal.*Task/i })).not.toBeNull()
  }
  expectBothKinds()
  await type(field, 'renew')
  expectBothKinds()
  await r.unmount()
})

it('filters a long source list and adds only the task chosen with the keyboard', async () => {
  const stat = await createStat({ title: 'Focus' })
  const titles = [...Array.from({ length: 205 }, (_, i) => `Review invoice ${i + 1}`), 'Review car renewal', 'Review home renewal']
  await mutateMany(titles.map((title, i) => ({ entity: 'task', entityId: `task-${i}`, patch: { title, created_at: jan(1) } })))
  const r = await render(<GoalsScreen tab="stats" stat={stat} />)
  await openEffects()
  await type(q<HTMLInputElement>('[data-effect-new-amount]')!, '2')
  const field = await searchSource('renewal')
  const matches = [...document.querySelectorAll('[role="option"]')]
  expect(matches).toHaveLength(2)
  const title = titles.find((name) => matches[1].textContent!.includes(name))!
  expect(title).toMatch(/renewal$/)
  await key(field, 'ArrowDown')
  await key(field, 'Enter')
  expect(q('[data-effect-source]')!.textContent).toContain(title)
  const again = await searchSource('no such source')
  expect(q('[role="option"]')).toBeNull()
  await key(again, 'Escape')
  expect(q('[data-effect-source]')!.textContent).toContain(title)
  expect(await db.effects.count()).toBe(0)
  await click(q('[data-effect-add]')!)
  await waitFor(() => !!q('[data-effect-text]'), 'saved task rule')
  expect(await db.effects.toArray()).toMatchObject([{ source_kind: 'task', source_id: `task-${titles.indexOf(title)}`, amount: 2 }])
  await r.unmount()
})

it('names the setting Goals and stats', async () => {
  const r = await render(<FeaturesSettings />)
  await waitFor(() => !!q('[data-goals-switch]'), 'goals setting')
  expect(q('[data-goals-switch]')?.textContent).toContain('Goals and stats')
  await r.unmount()
})

it('opens Stats first and remembers an explicit Goals selection', async () => {
  const r = await render(<GoalsScreen />)
  await waitFor(() => !!q('[data-segment="stats"]'), 'the switch')
  expect([...document.querySelectorAll('[data-segment]')].slice(0, 3).map((el) => el.textContent)).toEqual(['Stats', 'Goals', 'Measures'])
  expect(q('[data-stats-page]')).not.toBeNull()
  await click(q('[data-segment="goals"]')!)
  await r.unmount()
  const again = await render(<GoalsScreen />)
  await waitFor(() => !!q('[data-goals-page]'), 'Goals after a reload')
  await again.unmount()
})

function RoutedGoals() {
  const route = useRoute()
  return route.view === 'goals' ? <GoalsScreen {...route} /> : null
}

it.each([
  ['goals', 'goal', 'stats'],
  ['measures', 'measure', 'stats'],
  ['stats', 'stat', 'goals'],
] as const)('does not reopen an empty form on Forward to %s', async (tab, kind, initial) => {
  navigate({ view: 'today' })
  navigate({ view: 'goals', entryTab: initial })
  const r = await render(<RoutedGoals />)
  await waitFor(() => !!q(`[data-segment="${tab}"]`), 'tab control')
  await click(q(`[data-segment="${tab}"]`)!)
  await click(q(`[data-new-${kind}]`)!)
  expect(q(`[data-${kind}-form]`)).not.toBeNull()
  await act(async () => history.back())
  await waitFor(() => !!q(`[data-${initial}-page]`), 'Back to list')
  await act(async () => history.forward())
  await waitFor(() => !!q(`[data-${tab}-page]`), 'Forward to list')
  expect(q(`[data-${kind}-form]`)).toBeNull()
  await r.unmount()
})

it('keeps a new stat draft when an earlier goal save finishes', async () => {
  navigate({ view: 'today' })
  navigate({ view: 'goals', entryTab: 'stats' })
  const r = await render(<RoutedGoals />)
  let finish!: (id: string) => void
  const pending = new Promise<string>((resolve) => { finish = resolve })
  const save = vi.spyOn(goalActions, 'createGoal').mockReturnValueOnce(pending)
  await waitFor(() => !!q('[data-segment="goals"]'), 'Goals tab')
  await click(q('[data-segment="goals"]')!)
  await click(q('[data-new-goal]')!)
  await type(q<HTMLInputElement>('[data-goal-title]')!, 'Read')
  await click(q('[data-goal-save]')!)
  expect(save).toHaveBeenCalledOnce()
  await act(async () => history.back())
  await waitFor(() => !!q('[data-new-stat]'), 'Back to Stats')
  await click(q('[data-new-stat]')!)
  await type(q<HTMLInputElement>('[data-stat-title]')!, 'Energy')
  await act(async () => { finish('goal'); await pending })
  expect(q<HTMLInputElement>('[data-stat-title]')?.value).toBe('Energy')
  await r.unmount()
})

it('keeps the initial Stats tab on Back to /goals/', async () => {
  history.replaceState(null, '', '/goals/')
  window.dispatchEvent(new PopStateEvent('popstate'))
  const r = await render(<RoutedGoals />)
  await waitFor(() => !!q('[data-stats-page]'), 'initial Stats')
  await click(q('[data-segment="measures"]')!)
  await act(async () => history.back())
  await waitFor(() => location.pathname === '/goals/', 'Back')
  expect(q('[data-stats-page]')).not.toBeNull()
  expect(localStorage.getItem('ot.goals.tab')).toBe('measures')
  await r.unmount()
})

it('restores the initial Stats tab on Back without replacing the last choice', async () => {
  navigate({ view: 'today' })
  navigate({ view: 'goals' })
  const r = await render(<RoutedGoals />)
  await waitFor(() => !!q('[data-stats-page]'), 'Stats')
  await click(q('[data-segment="measures"]')!)
  expect(q('[data-measures-page]')).not.toBeNull()
  await act(async () => history.back())
  await waitFor(() => location.pathname === '/goals', 'Back')
  expect(q('[data-stats-page]')).not.toBeNull()
  expect(localStorage.getItem('ot.goals.tab')).toBe('measures')
  await r.unmount()
})

it('reads another window’s saved tab on a fresh visit but not on Back', async () => {
  navigate({ view: 'today' })
  navigate({ view: 'goals' })
  const r = await render(<RoutedGoals />)
  await waitFor(() => !!q('[data-stats-page]'), 'initial Stats')
  await click(q('[data-segment="goals"]')!)
  await act(async () => navigate({ view: 'today' }))
  localStorage.setItem('ot.goals.tab', 'measures')
  await act(async () => history.back())
  await waitFor(() => !!q('[data-goals-page]'), 'previous Goals entry')
  await act(async () => navigate({ view: 'today' }))
  await act(async () => navigate({ view: 'goals' }))
  await waitFor(() => !!q('[data-measures-page]'), 'another window’s choice')
  await r.unmount()
})

it('keeps a Goals selection in memory when storage refuses writes', async () => {
  navigate({ view: 'today' })
  navigate({ view: 'goals' })
  const r = await render(<RoutedGoals />)
  await waitFor(() => !!q('[data-stats-page]'), 'Stats')
  const write = vi.spyOn(platform.prefs, 'set').mockReturnValue(false)
  try {
    await click(q('[data-segment="goals"]')!)
    expect(q('[data-goals-page]')).not.toBeNull()
    await r.unmount()
    navigate({ view: 'today' })
    navigate({ view: 'goals' })
    const again = await render(<RoutedGoals />)
    await waitFor(() => !!q('[data-goals-page]'), 'Goals on a fresh visit')
    await again.unmount()
  } finally { write.mockRestore() }
})

it('honours an explicit Measures tab on a copied Goals entry', () => {
  const entry = { view: 'goals', entryTab: 'goals' } as const
  navigate(entry)
  navigate({ ...entry, tab: 'measures' })
  expect(location.pathname).toBe('/goals/measures')
})

// The goal's Delete is in its header's More actions menu.
async function deleteFromMenu(root: HTMLElement) {
  await click(await within(root).findByRole('button', { name: 'More actions' }))
  await click(await within(document.body).findByRole('menuitem', { name: /Delete/ }))
}

it('does not leave Stats if deletion finishes after Back', async () => {
  const id = await createGoal({ title: 'Read', start_date: null, target_date: null })
  navigate({ view: 'goals', tab: 'stats' })
  navigate({ view: 'goals', id })
  const r = await render(<RoutedGoals />)
  let finish!: () => void
  const pending = new Promise<void>((resolve) => { finish = resolve })
  const deletion = vi.spyOn(goalActions, 'deleteGoal').mockReturnValueOnce(pending)
  await deleteFromMenu(r.container)
  expect(deletion).toHaveBeenCalledWith(id)
  await act(async () => history.back())
  await waitFor(() => !!q('[data-stats-page]'), 'Stats')
  const pushes = vi.spyOn(history, 'pushState')
  await act(async () => { finish(); await pending })
  expect(location.pathname).toBe('/goals/stats')
  expect(pushes).not.toHaveBeenCalled()
  await r.unmount()
})

it('returns to the remaining goals after deletion', async () => {
  const id = await createGoal({ title: 'Read', start_date: null, target_date: null })
  const other = await createGoal({ title: 'Write', start_date: null, target_date: null })
  navigate({ view: 'goals', id })
  const r = await render(<RoutedGoals />)
  await deleteFromMenu(r.container)
  await waitFor(() => location.pathname === '/goals', 'return to list')
  expect(q(`[data-goal-row="${other}"]`)).not.toBeNull()
  expect(localStorage.getItem('ot.goals.tab')).toBeNull()
  await r.unmount()
})

it.each(['today', 'habits', 'missing'] as const)('opens the Goals list from the %s Goals link', async (source) => {
  const id = await createGoal({ title: 'Read', start_date: null, target_date: null, pinned_to_today: true })
  localStorage.setItem('ot.goals.tab', 'measures')
  if (source === 'habits') {
    await setGoalLink(id, 'habit', 'reading')
  }
  navigate(source === 'missing' ? { view: 'goals', id: 'missing' } : { view: source })
  const r = await render(source === 'missing' ? <GoalsScreen id="missing" /> : <GoalTrackerStrip today="2026-02-01" scope={source} />)
  const link = await within(r.container).findByRole('button', { name: source === 'missing' ? 'Back to Goals' : 'Goals' })
  await click(link)
  expect(location.pathname).toBe('/goals')
  await r.unmount()
  const page = await render(<RoutedGoals />)
  await waitFor(() => !!q('[data-segment="goals"]'), 'tab switch')
  expect(q('[data-goals-page]')).not.toBeNull()
  expect(localStorage.getItem('ot.goals.tab')).toBe('measures')
  const pushes = vi.spyOn(history, 'pushState')
  await act(async () => selectGoalsTab('goals'))
  expect(pushes).not.toHaveBeenCalled()
  await act(async () => navigate({ view: 'today' }))
  await act(async () => navigate({ view: 'goals' }))
  await waitFor(() => !!q('[data-measures-page]'), 'fresh visit still opens Measures')
  await page.unmount()
})

it('switches to Stats, remembers it, and shares the period with Measures (3.1)', async () => {
  storedPeriod.set(1)
  localStorage.setItem('ot.goals.tab', 'measures')
  const r = await render(<GoalsScreen />)
  await waitFor(() => !!q('[data-segment="stats"]'), 'the switch')
  expect(q('[data-measures-page]')).not.toBeNull()
  await click(q('[data-segment="stats"]')!)
  await waitFor(() => !!q('[data-stats-page]'), 'the Stats tab')
  await r.unmount()
  const again = await render(<GoalsScreen />)
  await waitFor(() => !!q('[data-stats-page]'), 'Stats after a reload')
  await again.unmount()
  const measures = await render(<GoalsScreen tab="measures" />)
  await waitFor(() => !!q('[data-measures-page]'), 'Measures')
  expect(storedPeriod.get()).toBe(1)
  await measures.unmount()
})

it('opens a direct Measures link without replacing the saved Goals tab', async () => {
  localStorage.setItem('ot.goals.tab', 'goals')
  const route = parseRoute('/goals/measures')
  if (route.view !== 'goals') throw new Error('Expected a Goals route')
  const direct = await render(<GoalsScreen tab={route.tab} />)
  await waitFor(() => !!q('[data-measures-page]'), 'linked Measures')
  expect(localStorage.getItem('ot.goals.tab')).toBe('goals')
  await direct.unmount()
  const again = await render(<GoalsScreen />)
  await waitFor(() => !!q('[data-goals-page]'), 'saved Goals tab')
  await again.unmount()
})

it('lists Nutrition Good +4 and Focus Bad (3.2)', async () => {
  const salad = await createActivity({ title: 'Salad', unit: '', serving: 1 })
  const nutrition = await createStat({ title: 'Nutrition', baseline: 58 }, jan(30))
  const focus = await createStat({ title: 'Focus', baseline: 38 }, jan(30) + 1)
  await addStatEffect(nutrition, { kind: 'activity', id: salad }, { trigger: '', amount: 4 })
  await logActivity(salad)
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => q(`[data-stat-row="${nutrition}"] [data-stat-level]`)?.textContent === '62', 'Nutrition 62')
  const row = q(`[data-stat-row="${nutrition}"]`)!
  expect(row.querySelector('[data-stat-band]')!.textContent).toBe('Good')
  expect(row.querySelector('[data-stat-change]')!.textContent).toContain('+4')
  expect(q(`[data-stat-row="${focus}"] [data-stat-band]`)!.textContent).toBe('Bad')
  expect(q(`[data-stat-row="${focus}"] [data-stat-change]`)).toBeNull()
  expect([...document.querySelectorAll('[data-stat-row]')].map((el) => el.getAttribute('data-stat-row'))).toEqual([nutrition, focus])
  await r.unmount()
})

it('shows one line and the guide on an empty tab (3.2)', async () => {
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => !!q('[data-stats-page] [data-empty-state], [data-stats-page] button'), 'the empty state')
  expect([...document.querySelectorAll('button')].some((b) => b.textContent === 'How stats work')).toBe(true)
  await r.unmount()
})

it('a stat\'s page: Friday Pizza ×2 −6, and adds "#admin late −1, cap −5" (3.3)', async () => {
  const pizza = await createActivity({ title: 'Pizza', unit: '', serving: 1 })
  const nutrition = await createStat({ title: 'Nutrition' }, jan(20))
  await addStatEffect(nutrition, { kind: 'activity', id: pizza }, { trigger: '', amount: -3 })
  await logActivity(pizza, { add: 2 }, { date: '2026-01-30' })
  await mutate('label', 'admin', { name: 'admin', color: '#888888', position: 1, created_at: 1, deleted_at: null })
  const r = await render(<GoalsScreen tab="stats" stat={nutrition} />)
  await waitFor(() => !!q('[data-stat-day="2026-01-30"]'), 'Friday')
  const friday = q('[data-stat-day="2026-01-30"]')!.querySelectorAll('span')
  expect([...friday].map((s) => s.textContent)).toEqual(['30 Jan', 'Pizza ×2', '−6'])
  expect(q('[data-stat-drift]')).not.toBeNull()
  expect(q('[data-goal-band]')).not.toBeNull()
  expect(q('[data-stat-effects]')).toBeNull()
  const button = await openEffects()
  await searchSource('#admin')
  await click(q('[role="option"]')!)
  await choose('[data-effect-trigger]', 'overdue')
  await type(q<HTMLInputElement>('[data-effect-new-amount]')!, '-1')
  await type(q<HTMLInputElement>('[data-effect-cap]')!, '-5')
  await click(q('[data-effect-add]')!)
  await waitFor(() => [...document.querySelectorAll('[data-effect-text]')].some((el) => el.textContent === '#admin · late · a task a day, cap −5'), 'the effect')
  await key(q('[data-effect-source]')!, 'Escape')
  await waitFor(() => document.activeElement === button, 'focus on Effects')
  expect(q('[data-stat-effects]')).toBeNull()
  await openEffects()
  await click(within(document.body).getByRole('button', { name: 'Remove #admin' }))
  await waitFor(() => document.querySelectorAll('[data-effect-text]').length === 1, 'removed effect')
  expect(q('[data-effect-text]')?.textContent).toContain('Pizza')
  await r.unmount()
})

it('breaks a stat down by calendar week, day and month, stepping between them', async () => {
  const pizza = await createActivity({ title: 'Pizza', unit: '', serving: 1 })
  const nutrition = await createStat({ title: 'Nutrition' }, jan(20))
  await addStatEffect(nutrition, { kind: 'activity', id: pizza }, { trigger: '', amount: -3 })
  await logActivity(pizza, { add: 2 }, { date: '2026-01-30' })
  const r = await render(<GoalsScreen tab="stats" stat={nutrition} />)
  await waitFor(() => !!q('[data-period-part]'), 'the breakdown')
  const name = () => q('[data-period-name]')!.textContent
  const part = () => q('[data-period-part]')?.textContent
  expect(name()).toBe('This week')
  expect(part()).toBe('Pizza ×2−6')
  expect(q('[data-period-change]')).not.toBeNull()
  expect(q<HTMLButtonElement>('[data-period-next]')!.disabled).toBe(true)
  await click(within(document.body).getByRole('radio', { name: 'Day' }))
  expect(name()).toBe('Today')
  expect(part()).toBeUndefined()
  await click(within(document.body).getByRole('radio', { name: 'Month' }))
  expect(name()).toBe('This month')
  await click(q('[data-period-prev]')!)
  expect(name()).toBe('January')
  expect(part()).toBe('Pizza ×2−6')
  expect(q<HTMLButtonElement>('[data-period-prev]')!.disabled).toBe(true)
  await click(q('[data-period-next]')!)
  expect(name()).toBe('This month')
  await r.unmount()
})

it('reads a week day by day and a month week by week, the older weeks folded', async () => {
  const pizza = await createActivity({ title: 'Pizza', unit: '', serving: 1 })
  const nutrition = await createStat({ title: 'Nutrition' }, jan(5))
  await addStatEffect(nutrition, { kind: 'activity', id: pizza }, { trigger: '', amount: -3 })
  for (const date of ['2026-01-13', '2026-01-27', '2026-01-29']) await logActivity(pizza, undefined, { date })
  const r = await render(<GoalsScreen tab="stats" stat={nutrition} />)
  await waitFor(() => !!q('[data-period-day]'), 'the days')
  const days = () => [...document.querySelectorAll<HTMLElement>('[data-period-day]')].map((d) => d.dataset.periodDay)
  // This week (26 January to 1 February): each day that moved, newest first, with its own rows.
  expect(days()).toEqual(['2026-01-29', '2026-01-27'])
  expect(q('[data-period-day="2026-01-29"] [data-period-part]')!.textContent).toBe('Pizza−3')
  expect(q('[data-period-change]')).not.toBeNull()
  await click(within(document.body).getByRole('radio', { name: 'Month' }))
  await click(q('[data-period-prev]')!)
  const weeks = () => [...document.querySelectorAll<HTMLElement>('[data-period-week]')].map((w) => w.dataset.periodWeek)
  expect(weeks()[0]).toBe('2026-01-26')
  expect(weeks()).toContain('2026-01-12')
  // The latest week is open; an older one shows only its name and change until it is opened.
  expect(days()).toContain('2026-01-29')
  expect(days()).not.toContain('2026-01-13')
  await click(q('[data-period-week="2026-01-12"] [data-period-week-toggle]')!)
  expect(days()).toContain('2026-01-13')
  await r.unmount()
})

it("a month's week reads the sum of the rows it opens to; its fading stays in Fading, and they add up to the change (stat-week-sum)", async () => {
  const run = await createActivity({ title: 'Run', unit: '', serving: 1 })
  const fitness = await createStat({ title: 'Fitness', baseline: 60 }, jan(5))
  await addStatEffect(fitness, { kind: 'activity', id: run }, { trigger: '', amount: 8 })
  for (const date of ['2026-01-06', '2026-01-13', '2026-01-14', '2026-01-27']) await logActivity(run, undefined, { date })
  const r = await render(<GoalsScreen tab="stats" stat={fitness} />)
  await waitFor(() => !!q('[data-period-day]'), 'the days')
  await click(within(document.body).getByRole('radio', { name: 'Month' }))
  await click(q('[data-period-prev]')!)
  const num = (el: Element | null) => Number((el?.textContent ?? '0').replace('−', '-').replace(/[^\d.+-]/g, '') || 0)
  const r1 = (n: number) => Math.round(n * 10) / 10
  const weekEls = [...document.querySelectorAll<HTMLElement>('[data-period-week]')]
  for (const w of weekEls) if (w.querySelector('[data-period-week-toggle]')!.getAttribute('aria-expanded') === 'false') await click(w.querySelector('[data-period-week-toggle]')!)
  let weeks = 0
  for (const w of [...document.querySelectorAll<HTMLElement>('[data-period-week]')]) {
    const head = num(w.querySelector('[data-period-week-toggle] .tabular-nums'))
    const rows = [...w.querySelectorAll('[data-period-part] .tabular-nums')].reduce((n, el) => n + num(el), 0)
    expect(head).toBe(r1(rows))
    weeks += head
  }
  const fading = num(q('[data-period-drift] .tabular-nums'))
  // The stat faded this month, so a week's change and its rows differ: the case this guards.
  expect(fading).not.toBe(0)
  expect(r1(weeks + fading)).toBe(num(q('[data-period-change] .tabular-nums')))
  await r.unmount()
})

it('names a habit\'s outcome in the breakdown', async () => {
  const date = '2026-02-01'
  await mutate('task', 'walk', { title: 'Walk', habit: true, recurrence: 'every day', due: { date: '2026-02-02' }, created_at: Date.now() })
  const id = await createStat({ title: 'Fitness', baseline: 60 })
  await addStatEffect(id, { kind: 'habit', id: 'walk' }, { trigger: 'missed', amount: -4 })
  await mutate('task', occurrenceId('walk', date), { series_id: 'walk', due: { date }, completed_at: Date.now(), skipped: true, failed: true })
  const page = await render(<GoalsScreen tab="stats" stat={id} />)
  await waitFor(() => !!q('[data-period-part]'), 'the part')
  expect(q('[data-period-part]')!.textContent).toBe('Walk failed−4')
  expect(q('[data-period-outcome]')!.textContent).toBe(' failed')
  await page.unmount()
})

it('names a tiny day tiny when only a done rule scores it', async () => {
  const date = '2026-02-01'
  await mutate('task', 'walk', { title: 'Walk', habit: true, recurrence: 'every day', due: { date: '2026-02-02' }, created_at: Date.now() })
  const id = await createStat({ title: 'Fitness', baseline: 60 })
  await addStatEffect(id, { kind: 'habit', id: 'walk' }, { trigger: 'done', amount: 4 })
  await mutate('task', occurrenceId('walk', date), { series_id: 'walk', due: { date }, completed_at: Date.now(), tiny: true })
  const page = await render(<GoalsScreen tab="stats" stat={id} />)
  await waitFor(() => !!q('[data-period-part]'), 'the part')
  expect(q('[data-period-part]')!.textContent).toBe('Walk tiny+2')
  await page.unmount()
})

it('opens the latest month week with an action, and its rows add up to the change', async () => {
  const salad = await createActivity({ title: 'Salad', unit: '', serving: 1 })
  const nutrition = await createStat({ title: 'Nutrition' }, jan(5))
  await addStatEffect(nutrition, { kind: 'activity', id: salad }, { trigger: '', amount: 0.6 })
  for (const date of ['2026-01-13', '2026-01-14']) await logActivity(salad, undefined, { date })
  const r = await render(<GoalsScreen tab="stats" stat={nutrition} />)
  await waitFor(() => !!q('[data-period-name]'), 'the breakdown')
  await click(within(document.body).getByRole('radio', { name: 'Month' }))
  await click(q('[data-period-prev]')!)
  const days = [...document.querySelectorAll<HTMLElement>('[data-period-day]')].map((d) => d.dataset.periodDay)
  // The week of 12 January holds the only actions, so it is the one open.
  expect(days).toEqual(['2026-01-14', '2026-01-13'])
  // Each day shows its own points to tenths (+0.6, no Other); with Fading they add up to Change exactly.
  const num = (el: Element | null) => Number(el?.textContent?.replace('−', '-') ?? 0)
  const parts = [...document.querySelectorAll('[data-period-day] [data-period-part] span:last-child')].map(num)
  expect(parts).toEqual([0.6, 0.6])
  const drift = num(q('[data-period-drift] span:last-child'))
  const change = num(q('[data-period-change] span:last-child'))
  expect(Math.round((parts.reduce((a, b) => a + b, 0) + drift) * 10) / 10).toBe(change)
  expect(document.querySelector('[data-period-part="other"]')).toBeNull()
  await r.unmount()
})

it('keeps a month week whose day rows cancel out', async () => {
  const m = await createMeasure({ title: 'Balance', kind: 'read', unit: '', format: 'number', places: 0, direction: 'up' })
  const id = await createStat({ title: 'Balance', kind: 'measured', measure_id: m, zero: 0, hundred: 100 }, jan(5))
  for (const [date, v] of [['2026-01-11', 50], ['2026-01-13', 60], ['2026-01-14', 50]] as const) await recordReading(m, date, v)
  const r = await render(<GoalsScreen tab="stats" stat={id} />)
  await waitFor(() => !!q('[data-period-name]'), 'the breakdown')
  await click(within(document.body).getByRole('radio', { name: 'Month' }))
  await click(q('[data-period-prev]')!)
  expect(q('[data-period-week="2026-01-12"]')).not.toBeNull()
  await r.unmount()
})

it.each(['keyboard', 'touch'])('undoes removal inside Effects by %s without closing the dialog', async (input) => {
  const stat = await createStat({ title: 'Nutrition' })
  const id = await createActivity({ title: 'Pizza', unit: '', serving: 1 })
  const effect = await addStatEffect(stat, { kind: 'activity', id }, { trigger: '', amount: -3 })
  const page = await render(<GoalsScreen tab="stats" stat={stat} />)
  await openEffects()
  const dialog = within(within(document.body).getByRole('dialog', { name: 'Effects' }))
  await click(dialog.getByRole('button', { name: 'Remove Pizza' }))
  await waitFor(() => !q('[data-effect-remove]'), 'removed')
  vi.setSystemTime(Date.now() + ACTION_TOAST_MS + 1)
  const undo = await dialog.findByRole('button', { name: 'Undo' })
  expect(document.activeElement).toBe(undo)
  if (input === 'keyboard') await act(async () => userEvent.keyboard('{Enter}'))
  else await act(async () => userEvent.pointer({ keys: '[TouchA]', target: undo }))
  await waitFor(() => !!q(`[data-effect="${effect}"]`), 'restored same effect')
  await waitFor(() => !dialog.queryByRole('button', { name: 'Undo' }), 'Undo dismissed')
  await page.unmount()
})

it('an activity moves a stat: −3 Nutrition on Pizza, then one logged (3.4)', async () => {
  const pizza = await createActivity({ title: 'Pizza', unit: '', serving: 1 })
  const nutrition = await createStat({ title: 'Nutrition' }, jan(20))
  const r = await render(<HabitsScreen activity={pizza} />)
  await waitFor(() => !!q(`[data-effect-target] option[value="stat:${nutrition}"]`), 'the stat in the picker')
  await choose('[data-effect-target]', `stat:${nutrition}`)
  await type(q<HTMLInputElement>('[data-effect-new-amount]')!, '-3')
  await click(q('[data-effect-add]')!)
  await waitFor(() => q('[data-effect-text]')?.textContent === 'Nutrition', 'the effect')
  await r.unmount()
  await logActivity(pizza)
  const tab = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => q(`[data-stat-row="${nutrition}"] [data-stat-level]`)?.textContent === '47', 'Nutrition 47')
  await tab.unmount()
})

it('opens the Stats guide from the tab and from a stat\'s page (5.1)', async () => {
  const { bundle } = await loadHelp()
  expect(bundle.screens['goals/stats']?.page).toBe('stats')
  let asked: string | undefined
  function Probe() { asked = useHelpRequest()?.screen; return null }
  const id = await createStat({ title: 'Focus' })
  for (const ui of [<GoalsScreen key="tab" tab="stats" />, <GoalsScreen key="page" tab="stats" stat={id} />]) {
    asked = undefined
    const r = await render(<><Probe />{ui}</>)
    await waitFor(() => !!q('button[data-help-screen="goals/stats"]'), 'the Help action')
    await click(q('button[data-help-screen="goals/stats"]')!)
    await waitFor(() => asked === 'goals/stats', 'the guide asked for')
    await r.unmount()
  }
})

it('an effect\'s trigger, threshold and cap change in place; a threshold keeps its sign (review)', async () => {
  const stat = await createStat({ title: 'Sleep' })
  const m = await createMeasure({ title: 'Balance', unit: '', kind: 'read', format: 'number', places: 0, direction: 'up' })
  const effect = await addStatEffect(stat, { kind: 'measure', id: m }, { trigger: 'under', amount: -2, threshold: -5 })
  const r = await render(<GoalsScreen tab="stats" stat={stat} />)
  await openEffects()
  await waitFor(() => q(`[data-effect-rule="${effect}"]`)?.textContent === 'under −5 · a day', 'the signed threshold')
  // A cancelled change is forgotten: reopening starts from what is saved.
  await click(q(`[data-effect-rule="${effect}"]`)!)
  await choose('[data-effect-rule-trigger]', 'over')
  await click([...document.querySelectorAll<HTMLButtonElement>(`[data-effect-rule-form="${effect}"] button`)].find((b) => b.textContent === 'Cancel')!)
  await click(q(`[data-effect-rule="${effect}"]`)!)
  expect((q('[data-effect-rule-trigger]') as HTMLSelectElement).value).toBe('under')
  expect((q('[data-effect-rule-threshold]') as HTMLInputElement).value).toBe('−5')
  await choose('[data-effect-rule-trigger]', 'over')
  await type(q('[data-effect-rule-cap]') as HTMLInputElement, '−4')
  await click(q('[data-effect-rule-save]')!)
  await waitFor(() => q(`[data-effect-rule="${effect}"]`)?.textContent === 'over −5 · a day, cap −4', 'the changed rule')
  const row = await db.effects.get(effect)
  expect([row!.trigger, row!.threshold, row!.cap, row!.amount]).toEqual(['over', -5, -4, -2])
  await r.unmount()
})

it('an edit writes only the fields that changed (review)', async () => {
  const stat = await createStat({ title: 'Focus' })
  const r = await render(<StatForm stat={(await db.stats.get(stat))!} onClose={() => {}} />)
  const before = await db.outbox.count()
  await type(q('[data-stat-baseline]') as HTMLInputElement, '60')
  await click(q('[data-stat-form] button[type="submit"]')!)
  await waitFor(() => db.stats.get(stat).then((x) => x?.baseline === 60), 'the baseline')
  const sent = (await db.outbox.toArray()).slice(before).map((o) => o.field)
  expect(sent).toEqual(['baseline'])
  await r.unmount()
})

it('fills the measured range from a goal and shows three weeks of fading', async () => {
  const m = await createMeasure({ title: 'Squat', kind: 'read', unit: 'kg', format: 'number', places: 1, direction: 'up' })
  await mutate('goal', 'goal1', { title: 'Squat 90 kg', metric_measure_id: m, metric_start: 60, metric_target: 90, created_at: jan(1) })
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => !!q("[data-new-stat]"), "new stat")
  await click(q('[data-new-stat]')!)
  await click(q('[data-segment="measured"]')!)
  await choose('[data-stat-measure]', m)
  await choose('[data-stat-goal]', 'goal1')
  expect(q<HTMLInputElement>('[data-stat-zero]')!.value).toContain('60')
  expect(q<HTMLInputElement>('[data-stat-hundred]')!.value).toContain('90')
  await r.unmount()
  const id = await createStat({ title: 'Strength', kind: 'measured', measure_id: m, zero: 60, hundred: 90 })
  await recordReading(m, '2026-01-11', 90)
  const gym = await createActivity({ title: 'Gym', unit: '', serving: 1 })
  const page = await render(<GoalsScreen tab="stats" stat={id} />)
  await waitFor(() => !!q('[data-stat-estimate]'), 'estimate')
  expect(q('[data-stat-estimate]')!.textContent).toContain('Squat ≈ 82.7 kg (tested 90 kg, 3 weeks ago)')
  expect(q('[data-stat-drift]')!.textContent).toContain('60 kg')
  const source = await searchSource('Squat')
  expect(q('[role="option"]')).toBeNull()
  await type(source, 'Gym')
  await click(q('[role="option"]')!)
  expect(q('[data-effect-new-amount]')).toBeNull()
  await click(q('[data-effect-add]')!)
  await waitFor(() => q('[data-effect-text]')?.textContent === 'Gym', 'Gym holds Strength')
  await logActivity(gym)
  await waitFor(() => !!q('[data-stat-moved]')?.textContent?.includes('Regained'), 'a workout regains strength')
  const previous = bulkToast()?.undoId
  await click(q('[data-effect-remove]')!)
  await waitFor(() => !!bulkToast()?.undoId && bulkToast()?.undoId !== previous, 'global undo for a measured stat')
  await page.unmount()
})

it('opens on the current week when it only has fading', async () => {
  const pizza = await createActivity({ title: 'Pizza', unit: '', serving: 1 })
  const nutrition = await createStat({ title: 'Nutrition' }, jan(10))
  await addStatEffect(nutrition, { kind: 'activity', id: pizza }, { trigger: '', amount: -9 })
  await logActivity(pizza, undefined, { date: '2026-01-14' })
  const r = await render(<GoalsScreen tab="stats" stat={nutrition} />)
  await waitFor(() => !!q('[data-period-name]'), 'the breakdown')
  expect(q('[data-period-name]')!.textContent).toBe('This week')
  expect(q('[data-period-drift]')).not.toBeNull()
  await r.unmount()
})

it('a composite shows its members\' changes, not a breakdown, even linked both ways (stat-page-periods)', async () => {
  const gym = await createActivity({ title: 'Gym', unit: '', serving: 1 })
  const x = await createStat({ title: 'Fitness', baseline: 50 }, jan(20))
  const y = await createStat({ title: 'Sleep', baseline: 50 }, jan(20))
  await addStatEffect(x, { kind: 'activity', id: gym }, { trigger: '', amount: 10 })
  const a = await createStat({ title: 'Body', kind: 'composite' }, jan(20))
  const b = await createStat({ title: 'Mind', kind: 'composite' }, jan(20))
  await addStatMember(a, x, 1)
  await addStatMember(b, y, 1)
  await mutate('effect', 'a-b', { source_kind: 'stat', source_id: b, target_kind: 'stat', target_id: a, weight: 1, position: 1 })
  await mutate('effect', 'b-a', { source_kind: 'stat', source_id: a, target_kind: 'stat', target_id: b, weight: 1, position: 1 })
  await logActivity(gym, undefined, { date: '2026-01-30' })
  // Either composite may be worked out first (ids are random); neither may gain an Other part.
  for (const id of [a, b]) {
    const r = await render(<GoalsScreen tab="stats" stat={id} />)
    await waitFor(() => !!q('[data-member-change]'), 'the members\' changes')
    expect(q('[data-stat-period-breakdown]')).toBeNull()
    await r.unmount()
  }
})

it('opens a self-linked composite with its members', async () => {
  const a = await createStat({ title: 'Nutrition', baseline: 60 })
  const c = await createStat({ title: 'Health', kind: 'composite' })
  await addStatMember(c, a, 35)
  await mutate('effect', 'loop', { source_kind: 'stat', source_id: c, target_kind: 'stat', target_id: c, weight: 20 })
  const r = await render(<GoalsScreen tab="stats" stat={c} />)
  await waitFor(() => !!q(`[data-member="${a}"] [data-member-change]`), 'the member')
  expect(q(`[data-stat-page="${c}"]`)).toBeTruthy()
  // Health listed under itself does not unfold into itself (stat-parts-unfold).
  expect(q(`[data-member="${c}"]`)).not.toBeNull()
  expect(q(`[data-unfold-member="${c}"]`)).toBeNull()
  await r.unmount()
})

it('shows Health first, remembers chart ticks and guards synced loops', async () => {
  const a = await createStat({ title: 'Nutrition', baseline: 60 })
  const b = await createStat({ title: 'Fitness', baseline: 70 })
  const c = await createStat({ title: 'Health', kind: 'composite' })
  await addStatMember(c, a, 35)
  await addStatMember(c, b, 25)
  await mutate('effect', 'loop', { source_kind: 'stat', source_id: c, target_kind: 'stat', target_id: c, weight: 20 })
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => q('[data-stat-row] [data-stat-level]')?.textContent === '64', 'weighted Health')
  expect(document.querySelectorAll('[data-stats-list] > li')).toHaveLength(1)
  expect(q(`[data-stat-row="${c}"] [data-stat-row="${a}"]`)).toBeTruthy()
  await click(q(`[data-stat-tick="${c}"]`)!)
  await click(q(`[data-stat-tick="${a}"]`)!)
  await click(q('[data-fold-stat][aria-expanded="true"]')!)
  expect(q(`[data-stat-row="${a}"]`)).toBeNull()
  await r.unmount()
  const reopened = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => document.querySelectorAll('[data-stat-line]').length === 2, 'two lines')
  expect(document.querySelectorAll('[data-over-time]')).toHaveLength(1)
  expect(q(`[data-stat-row="${a}"]`)).toBeNull()
  await click(q('[data-fold-stat][aria-expanded="false"]')!)
  expect(q(`[data-stat-row="${a}"]`)).toBeTruthy()
  await reopened.unmount()
})

it('sorts roots and members strictly by score, composites among the rest, without changing the saved order (stat-score-sort)', async () => {
  const empty = await createStat({ title: 'Empty composite', kind: 'composite' }, jan(1))
  const health = await createStat({ title: 'Health', kind: 'composite' }, jan(2))
  const missing = await createStat({ title: 'No reading', kind: 'measured' }, jan(3))
  const zero = await createStat({ title: 'Zero', baseline: 0 }, jan(4))
  const first = await createStat({ title: 'First', baseline: 90 }, jan(5))
  const second = await createStat({ title: 'Second', baseline: 90 }, jan(6))
  const low = await createStat({ title: 'Sleep', baseline: 30 })
  const high = await createStat({ title: 'Nutrition', baseline: 70 })
  await mutate('effect', await addStatMember(health, low, 1), { position: 1 })
  await mutate('effect', await addStatMember(health, high, 1), { position: 2 })

  const roots = '[data-stats-list] > [data-stat-row]'
  const members = `[data-stat-row="${health}"] > ul > [data-stat-row]`
  const rows = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].map((el) => el.dataset.statRow)
  const toggle = async (checked: boolean) => {
    await click(q('button[aria-label="More actions"]')!)
    const item = [...document.querySelectorAll('[role="menuitemcheckbox"]')].find((el) => el.textContent?.includes('Sort by score'))
    expect(item?.getAttribute('aria-checked')).toBe(String(checked))
    await click(item!)
  }
  const page = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => rows(roots).length === 6, 'all stats')
  const original = [empty, health, missing, zero, first, second]
  expect(rows(roots)).toEqual(original)
  expect(rows(members)).toEqual([low, high])
  await click(q(`[data-stat-tick="${low}"]`)!)
  await toggle(false)
  // Health (a composite of 30 and 70) sits between the 90s and the 0, not first.
  const ranked = [first, second, health, zero, empty, missing]
  expect(rows(roots)).toEqual(ranked)
  expect(rows(members)).toEqual([high, low])
  await click(q(`[data-fold-stat="${health}"]`)!)
  await page.unmount()

  const reopened = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => rows(roots).length === 6, 'all stats after reopening')
  expect(rows(roots)).toEqual(ranked)
  await toggle(true)
  expect(rows(roots)).toEqual(original)
  expect(rows(members)).toEqual([])
  expect(q(`[data-stat-line="${low}"]`)).not.toBeNull()
  await click(q(`[data-fold-stat="${health}"]`)!)
  expect(rows(members)).toEqual([low, high])
  await reopened.unmount()
})

it('shows four shares on Health and caps Strength at 100', async () => {
  const id = await createStat({ title: 'Health', kind: 'composite' })
  for (const [title, baseline, weight] of [['Nutrition',60,35],['Fitness',70,25],['Sleep',50,20]] as const) {
    await addStatMember(id, await createStat({ title, baseline }), weight)
  }
  const m = await createMeasure({ title: 'Squat', kind: 'read', unit: 'kg', format: 'number', places: 1, direction: 'up' })
  await recordReading(m,'2026-02-01',117)
  await addStatMember(id,await createStat({ title: 'Strength', kind: 'measured', measure_id: m, zero: 0, hundred: 100 }),20)
  const page = await render(<GoalsScreen tab="stats" stat={id} />)
  await waitFor(() => q('[data-stat-level]')?.textContent === '69', 'rounded 68.5')
  for (const [name, level, share] of [['Nutrition','60','35%'], ['Fitness','70','25%'], ['Strength','117','20%'], ['Sleep','50','20%']]) {
    const row = within(q(`input[aria-label="Weight of ${name}"]`)!.closest<HTMLElement>('[data-member]')!)
    expect(row.getByText(name)).toBeTruthy()
    expect(row.getByText(level)).toBeTruthy()
    expect(row.getByText(share)).toBeTruthy()
  }
  await page.unmount()
})

it('distinguishes a member at zero from a member without a reading', async () => {
  const id = await createStat({ title: 'Health', kind: 'composite' })
  const zero = await createStat({ title: 'Focus', baseline: 0 })
  const missing = await createStat({ title: 'Strength', kind: 'measured' })
  await addStatMember(id, zero, 1)
  await addStatMember(id, missing, 1)
  const page = await render(<GoalsScreen tab="stats" stat={id} />)
  await waitFor(() => !!q(`[data-member="${missing}"]`), 'both members')
  expect(within(q(`[data-member="${zero}"]`)!).getByText('0')).toBeTruthy()
  expect(within(q(`[data-member="${missing}"]`)!).getByText('No reading')).toBeTruthy()
  await page.unmount()
})

it('shows Gym frequency on the habit page', async () => {
  await mutate('task', 'gym', { title: 'Gym', habit: true, recurrence: 'every day', due: { date: '2025-11-01' }, created_at: Date.UTC(2025,10,1) })
  for (const days of [8,12]) {
    for (let i = 0; i < days; i++) {
      const date = addDaysISO('2026-02-01', -i - (days === 8 ? 28 : 0))
      await mutate('task', occurrenceId('gym',date), { series_id: 'gym', due: { date }, completed_at: Date.parse(date+'T12:00:00Z') })
    }
  }
  const page = await render(<HabitsScreen id="gym" />)
  await waitFor(() => q('[data-habit-rate]')?.textContent === '3 a week, up from 2', 'Gym weekly comparison')
  await page.unmount()
})

it('starts a stat’s levels at a level set before it was made', async () => {
  const id = await createStat({ title: 'Calm' }, Date.now())
  await mutate('goal_metric_entry', 'early', { goal_id: '', measure_id: null, stat_id: id, mode: 'set', date: addDaysISO('2026-02-01', -3), value: 80, note: '', created_at: Date.now(), deleted_at: null })
  const page = await render(<GoalsScreen tab="stats" stat={id} />)
  await waitFor(() => Number(q('[data-stat-level]')?.textContent) > 70, 'the early set, faded a little')
  expect(Number(q('[data-stat-level]')!.textContent)).toBeLessThan(80)
  await page.unmount()
})

it('sets an effort stat by hand: the level reads it, the breakdown names it, Undo takes it back', async () => {
  const id = await createStat({ title: 'Mood' }, jan(10))
  const page = await render(<GoalsScreen tab="stats" stat={id} />)
  await waitFor(() => q('[data-stat-level]')?.textContent === '50', 'the baseline')
  await click(q('button[aria-label="More actions"]')!)
  await click(q('[data-stat-set]')!)
  const value = q<HTMLInputElement>('[data-stat-set-value]')!
  await type(value, '120')
  await click(q('[data-stat-set-save]')!)
  expect(q('[data-stat-set-level]')?.textContent).toContain('0 to 100')
  await type(value, '80')
  await click(q('[data-stat-set-save]')!)
  await waitFor(() => q('[data-stat-level]')?.textContent === '80', 'set to 80')
  expect(q('[data-period-part^="set:"]')?.textContent).toBe('Set by hand+30')
  expect(q('[data-stat-set-day]')?.textContent).toContain('Set by hand+30')
  await waitFor(() => !!bulkToast()?.undoId, 'an Undo')
  expect(q('[data-stat-set]')).toBeNull()
  await page.unmount()
})

it('scores a failed habit immediately and removes the penalty on correction', async () => {
  const date = '2026-02-01'
  await mutate('task', 'walk', { title: 'Walk', habit: true, recurrence: 'every day', due: { date: '2026-02-02' }, created_at: Date.now() })
  const id = await createStat({ title: 'Fitness', baseline: 60 })
  await addStatEffect(id, { kind: 'habit', id: 'walk' }, { trigger: 'missed', amount: -4 })
  const record = occurrenceId('walk', date)
  await mutate('task', record, { series_id: 'walk', due: { date }, completed_at: Date.now(), skipped: true, failed: true })
  const page = await render(<GoalsScreen tab="stats" stat={id} />)
  await waitFor(() => q('[data-stat-level]')?.textContent === '56', 'today’s penalty')
  await openEffects()
  expect(q('[data-effect-rule]')?.textContent).toContain('failed')
  await mutate('task', record, { failed: false })
  await waitFor(() => q('[data-stat-level]')?.textContent === '60', 'excused skip')
  await page.unmount()
})

it('opens shared subtrees only on the chosen path', async () => {
  const leaf = await createStat({ title: 'Steps' })
  const shared = await createStat({ title: 'Movement', kind: 'composite' })
  await addStatMember(shared, leaf, 1)
  for (const title of ['Health', 'Outdoors']) {
    const parent = await createStat({ title, kind: 'composite' })
    await addStatMember(parent, shared, 1)
  }
  const r = await render(<GoalsScreen tab="stats" />)
  const rows = () => document.querySelectorAll(`[data-stat-row="${leaf}"]`)
  await waitFor(() => document.querySelectorAll(`[data-fold-stat="${shared}"]`).length === 2, 'both copies')
  expect(rows()).toHaveLength(0)
  await click(q(`[data-fold-stat="${shared}"]`)!)
  expect(rows()).toHaveLength(1)
  await r.unmount()
})

it('keeps a rootless pair of synced composites reachable without repeating an ancestor', async () => {
  const a = await createStat({ title: 'A', kind: 'composite' })
  const b = await createStat({ title: 'B', kind: 'composite' })
  for (const [source, target] of [[a, b], [b, a]]) {
    await mutate('effect', source, { source_kind: 'stat', source_id: source, target_kind: 'stat', target_id: target, weight: 1 })
  }
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => document.querySelectorAll('[data-stat-row]').length === 2, 'two reachable stats')
  expect(document.querySelectorAll('[data-stats-list] > li')).toHaveLength(1)
  expect(q(`[data-stat-row="${a}"]`)).toBeTruthy()
  expect(q(`[data-stat-row="${b}"]`)).toBeTruthy()
  expect(q('[data-stat-row] [data-stat-row] [data-fold-stat]')).toBeNull()
  await r.unmount()
})

it('allows folding and chart selection when storage refuses writes', async () => {
  const leaf = await createStat({ title: 'Steps' })
  const parent = await createStat({ title: 'Fitness', kind: 'composite' })
  await addStatMember(parent, leaf, 1)
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => !!q('[data-fold-stat]'), 'member control')
  const blocked = vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
  try {
    await click(q('[data-fold-stat]')!)
    expect(q(`[data-stat-row="${leaf}"]`)).toBeNull()
    await click(q('[data-fold-stat]')!)
    await click(q(`[data-stat-tick="${leaf}"]`)!)
    expect(q(`[data-stat-line="${leaf}"]`)).toBeTruthy()
    expect(blocked).toHaveBeenCalled()
  } finally {
    blocked.mockRestore()
    await r.unmount()
  }
})

it('a composite\'s members show their own change over the chosen period, whatever their weights (stat-page-periods)', async () => {
  const choc = await createActivity({ title: 'Eat chocolate', unit: 'g', serving: 15 })
  const gym = await createActivity({ title: 'Gym', unit: '', serving: 1 })
  const nutrition = await createStat({ title: 'Nutrition', baseline: 50 }, jan(20))
  const fitness = await createStat({ title: 'Fitness', baseline: 50 }, jan(20))
  await addStatEffect(nutrition, { kind: 'activity', id: choc }, { trigger: '', amount: -1 })
  await addStatEffect(fitness, { kind: 'activity', id: gym }, { trigger: '', amount: 1 })
  const health = await createStat({ title: 'Health', kind: 'composite' }, jan(20))
  await addStatMember(health, nutrition, 35)
  await addStatMember(health, fitness, 25)
  // Two 15 g logs and three gym sessions today, Sunday 1 February.
  await logActivity(choc)
  await logActivity(choc)
  for (let i = 0; i < 3; i++) await logActivity(gym)
  const r = await render(<GoalsScreen tab="stats" stat={health} />)
  const change = (id: string) => q(`[data-member="${id}"] [data-member-change]`)
  await waitFor(() => change(nutrition)?.textContent === '−2' && change(fitness)?.textContent === '+3', 'this week\'s changes')
  // The week before moved neither.
  await click(q('[data-period-prev]')!)
  await waitFor(() => change(nutrition)?.textContent === '–' && change(fitness)?.textContent === '–', 'last week\'s changes')
  await r.unmount()
})

it('Day, Week and Month set the chart\'s span, and the arrows step it (stat-page-periods)', async () => {
  const id = await createStat({ title: 'Calm', baseline: 50 }, jan(20))
  const r = await render(<GoalsScreen tab="stats" stat={id} />)
  const axis = () => q('[data-goal-axis]')?.getAttribute('data-goal-axis')
  const dates = () => [...document.querySelectorAll('[data-goal-date]')].map((p) => p.getAttribute('data-goal-date'))
  // Sunday 1 February: the week from Monday 26 January.
  await waitFor(() => axis() === '2026-01-26/2026-02-01', 'this week')
  expect(dates()).toEqual(['2026-01-26', '2026-01-27', '2026-01-28', '2026-01-29', '2026-01-30', '2026-01-31', '2026-02-01'])
  await click([...document.querySelectorAll<HTMLElement>('[role="radio"], button')].find((b) => b.textContent === 'Day')!)
  // A day reads in the seven days up to it.
  await waitFor(() => axis() === '2026-01-26/2026-02-01' && q('[data-stat-period]')?.getAttribute('data-stat-period') === 'day', 'today')
  await click(q('[data-period-prev]')!)
  await waitFor(() => axis() === '2026-01-25/2026-01-31', 'yesterday')
  await click([...document.querySelectorAll<HTMLElement>('[role="radio"], button')].find((b) => b.textContent === 'Month')!)
  // From 31 January the month is January; the stat began on the 20th.
  await waitFor(() => axis() === '2026-01-01/2026-01-31', 'January')
  expect(dates()[0]).toBe('2026-01-20')
  expect(dates().at(-1)).toBe('2026-01-31')
  await r.unmount()
})

it('the Stats tab shows a radar of the core stats, each spoke coloured by its score and named at its tip; a name opens its stat (stat-radar, radar-labels)', async () => {
  const ids = []
  for (const [title, baseline] of [['Sleep', 90], ['Food', 50], ['Focus', 20]] as const) ids.push(await createStat({ title, baseline }))
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => document.querySelectorAll('[data-stat-radar] [data-radar-stat]').length === 3, 'three spokes')
  expect([...document.querySelectorAll('[data-radar-spoke]')].map((l) => l.getAttribute('data-radar-spoke')).sort()).toEqual([...ids].sort())
  const spoke = (id: string) => q(`[data-radar-spoke="${id}"]`)!.getAttribute('stroke')
  expect(spoke(ids[2])).toBe('var(--ot-hue-red-solid)')
  expect(spoke(ids[0])).toContain('--ot-hue-green-solid')
  // Each spoke's tip names its stat and its score; there is no legend (radar-labels).
  expect(q('[data-radar-legend]')).toBeNull()
  expect(document.querySelectorAll('[data-stat-radar] > div > [data-radar-stat]')).toHaveLength(3)
  for (const id of ids) expect(q(`[data-radar-stat="${id}"] [data-radar-score="${id}"]`)).not.toBeNull()
  // Clockwise from the top: the top label grows up from its tip, centred; the others away from the plot, to the side.
  const [top, right, left] = [...document.querySelectorAll<HTMLElement>('[data-stat-radar] > div > [data-radar-stat]')].map((b) => b.className.split(' '))
  expect(top).toEqual(expect.arrayContaining(['-translate-y-full', '-translate-x-1/2']))
  expect(right).toContain('translate-x-0')
  expect(left).toContain('-translate-x-full')
  const open = q<HTMLElement>(`[data-radar-stat="${ids[1]}"]`)!
  expect(open.getAttribute('aria-label')).toContain('Food')
  await click(open)
  expect(location.pathname).toBe(`/goals/stats/${ids[1]}`)
  await r.unmount()
})

it('a mouse over the radar picks the nearest spoke and shows its card; a touch shows none (stats-activities-polish)', async () => {
  const ids = []
  for (const [title, baseline] of [['Sleep', 90], ['Food', 50], ['Focus', 20]] as const) ids.push(await createStat({ title, baseline }))
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => document.querySelectorAll('[data-stat-radar] [data-radar-stat]').length === 3, 'three spokes')
  const box = q<HTMLElement>('[data-stat-radar] > div')!
  vi.spyOn(box, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 300, height: 300, right: 300, bottom: 300, x: 0, y: 0, toJSON: () => ({}) })
  const move = (x: number, y: number, pointerType: string) => act(async () => { box.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y, pointerType })) })
  // Straight up from the centre: Sleep, the first spoke, clockwise from the top.
  await move(150, 40, 'touch')
  expect(q('[data-radar-tip]')).toBeNull()
  await move(150, 40, 'mouse')
  await waitFor(() => !!q('[data-radar-tip]'), 'card')
  // The card is the stat at the top: its label grows up from its tip.
  const top = [...document.querySelectorAll<HTMLElement>('[data-stat-radar] > div > [data-radar-stat]')].find((l) => l.className.split(' ').includes('-translate-y-full'))!
  const id = top.dataset.radarStat!
  const tip = q(`[data-radar-tip="${id}"]`)!
  const [title, score] = ([['Sleep', 90], ['Food', 50], ['Focus', 20]] as const)[ids.indexOf(id)]
  expect(tip.textContent).toContain(title)
  expect(tip.textContent).toContain(String(score))
  expect(tip.getAttribute('aria-hidden')).toBe('true')
  // Bounded and wrapping, so a 140-character name stays in the card (PR 190 review).
  expect(tip.className).toContain('max-w-56')
  expect(tip.querySelector('.break-words')!.textContent).toBe(title)
  expect(q(`[data-radar-spoke="${id}"]`)!.getAttribute('stroke-width')).toBe('4')
  // At the centre every direction is close: nothing is picked.
  await move(150, 150, 'mouse')
  await waitFor(() => !q('[data-radar-tip]'), 'none at the centre')
  await r.unmount()
})

it('a stat with no reading shows a dash at its tip, read in full as No reading (radar-labels)', async () => {
  await createStat({ title: 'Sleep', baseline: 90 })
  await createStat({ title: 'Food', baseline: 50 })
  const missing = await createStat({ title: 'Weight', kind: 'measured' })
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => document.querySelectorAll('[data-stat-radar] [data-radar-stat]').length === 3, 'three spokes')
  expect(q(`[data-radar-score="${missing}"]`)!.textContent).toBe('–')
  expect(q(`[data-radar-stat="${missing}"]`)!.getAttribute('aria-label')).toBe('Open Weight, No reading')
  await r.unmount()
})

it('two stats draw no radar (stat-radar)', async () => {
  await createStat({ title: 'Sleep', baseline: 90 })
  const b = await createStat({ title: 'Food', baseline: 50 })
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => !!q(`[data-stat-row="${b}"]`), 'the list')
  expect(q('[data-stat-radar]')).toBeNull()
  await r.unmount()
})

it("a composite's page shows a radar of its parts (stat-radar)", async () => {
  const parts = []
  for (const title of ['Sleep', 'Food', 'Moves']) parts.push(await createStat({ title, baseline: 60 }))
  const c = await createStat({ title: 'Health', kind: 'composite' })
  for (const p of parts) await addStatMember(c, p, 1)
  const r = await render(<GoalsScreen tab="stats" stat={c} />)
  await waitFor(() => document.querySelectorAll('[data-stat-radar] [data-radar-stat]').length === 3, 'the parts radar')
  // In the order of the Made of list.
  await waitFor(() => document.querySelectorAll('[data-member]').length === 3, 'the parts list')
  expect([...document.querySelectorAll('[data-radar-stat]')].map((b) => b.getAttribute('data-radar-stat')))
    .toEqual([...document.querySelectorAll('[data-member]')].map((m) => m.getAttribute('data-member')))
  expect([...document.querySelectorAll('[data-radar-stat]')].map((b) => b.getAttribute('data-radar-stat')).sort()).toEqual([...parts].sort())
  await r.unmount()
})

it("a member sits in from the start only, its score and chart in every row's column, and every row keeps to one line (stats-member-indent, stats-phone-rows)", async () => {
  const a = await createStat({ title: 'Nutrition', baseline: 60 })
  const c = await createStat({ title: 'Health', kind: 'composite' })
  await addStatMember(c, a, 35)
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => !!q(`[data-stat-members="${c}"] [data-stat-row="${a}"] [data-stat-level]`), 'the member row')
  const list = q(`[data-stat-members="${c}"]`)!
  // In from the start only: the level and the chart keep every row's column at the end.
  for (const cls of ['ms-2', 'sm:ms-6']) expect(list.classList.contains(cls)).toBe(true)
  for (const cls of ['me-2', 'sm:me-6']) expect(list.classList.contains(cls)).toBe(false)
  // One line at every width: the name shrinks (two lines on a phone), the score and chart never wrap under it.
  const row = q(`[data-stat-row="${a}"] > div`)!
  expect(row.classList.contains('flex-wrap')).toBe(false)
  const name = row.querySelector('button[class*="flex-1"]')!
  for (const cls of ['min-w-0', 'flex-1']) expect(name.classList.contains(cls)).toBe(true)
  // No empty fold column: a row starts with its tick, and a composite's fold stands where a stat's mark does.
  expect(row.firstElementChild!.tagName).toBe('LABEL')
  const fold = q(`[data-stat-row="${c}"] > div > label + [data-fold-stat="${c}"]`)!
  expect(fold).not.toBeNull()
  // On touch the fold is its own 44 px slot, nothing pulled over it; a stat's mark widens to keep the names in line (PR 190 review).
  expect(fold.className).toContain('pointer-coarse:size-11')
  expect(fold.className).not.toMatch(/pointer-coarse:-m[es]-/)
  expect(q(`[data-stat-row="${a}"] [data-hue], [data-stat-row="${a}"] button span.w-5`)!.className).toContain('pointer-coarse:w-9')
  // On a phone the arrow after the name goes: the whole name opens the stat.
  expect(name.lastElementChild!.getAttribute('class')).toContain('max-sm:hidden')
  await r.unmount()
})

it("a composite in a composite: each row's score travels with its chart, never inside the stretching name (stats-member-indent)", async () => {
  const a = await createStat({ title: 'Nutrition', baseline: 60 })
  const health = await createStat({ title: 'Health', kind: 'composite' })
  const life = await createStat({ title: 'Life', kind: 'composite' })
  await addStatMember(health, a, 35)
  await addStatMember(life, health, 50)
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => !!q(`[data-stat-members="${life}"] [data-stat-row="${health}"]`), 'Health under Life')
  const fold = q(`[data-stat-members="${life}"] [data-fold-stat="${health}"]`)
  if (fold && fold.getAttribute('aria-expanded') === 'false') await click(fold)
  await waitFor(() => !!q(`[data-stat-members="${health}"] [data-stat-row="${a}"]`), 'Nutrition under Health')
  for (const id of [life, health, a]) {
    const level = q(`[data-stat-row="${id}"] > div [data-stat-level]`)!
    const trail = level.closest('[data-stat-trail]')!
    expect(trail).not.toBeNull()
    expect(trail.closest('button')).toBeNull()
    expect(trail.classList.contains('shrink-0')).toBe(true)
    // The chart, when shown, sits in the same group.
    const chart = q(`[data-stat-row="${id}"] > div button[aria-label^="What moved"]`)
    if (chart) expect(chart.parentElement).toBe(trail)
  }
  await r.unmount()
})

it("a composite's page unfolds its parts top down and opens a part by its name (stat-parts-unfold)", async () => {
  const run = await createStat({ title: 'Running', baseline: 60 })
  const fit = await createStat({ title: 'Fitness', kind: 'composite' })
  const health = await createStat({ title: 'Health', kind: 'composite' })
  await addStatMember(fit, run, 1)
  await addStatMember(health, fit, 1)
  const r = await render(<GoalsScreen tab="stats" stat={health} />)
  const unfold = (id: string) => q<HTMLButtonElement>(`[data-unfold-member="${id}"]`)
  await waitFor(() => !!unfold(fit), "Fitness's chevron")
  expect(unfold(fit)!.getAttribute('aria-label')).toBe('Parts of Fitness')
  expect(unfold(fit)!.getAttribute('aria-expanded')).toBe('false')
  expect(q(`[data-member-parts="${fit}"]`)).toBeNull()
  // A composite unfolds to its own members, each with its score and chevron.
  await click(unfold(fit)!)
  await waitFor(() => !!q(`[data-member-parts="${fit}"] [data-member="${run}"]`), 'Running under Fitness')
  expect(unfold(fit)!.getAttribute('aria-expanded')).toBe('true')
  // A stat that is not a composite unfolds to its breakdown, without a second page heading.
  await click(unfold(run)!)
  await waitFor(() => !!q(`[data-member-breakdown="${run}"]`), "Running's breakdown")
  expect(document.querySelectorAll('#stat-breakdown').length).toBe(0)
  // The reading column holds without the heading.
  expect(q(`[data-member-breakdown="${run}"]`)!.parentElement!.className).toContain('max-w-2xl')
  // Folding Fitness hides everything under it.
  await click(unfold(fit)!)
  await waitFor(() => !q(`[data-member-parts="${fit}"]`), 'folded')
  // The name opens the part's page.
  await click(q<HTMLElement>(`[data-open-member="${fit}"]`)!)
  expect(location.pathname).toBe(`/goals/stats/${fit}`)
  await r.unmount()
})

it("a deep chain of parts stops indenting after three levels (stat-parts-unfold)", async () => {
  const leaf = await createStat({ title: 'Steps', baseline: 50 })
  let below = leaf
  const chain: string[] = []
  for (const title of ['D', 'C', 'B', 'A']) {
    const c = await createStat({ title, kind: 'composite' })
    await addStatMember(c, below, 1)
    chain.unshift(c)
    below = c
  }
  const top = await createStat({ title: 'Life', kind: 'composite' })
  await addStatMember(top, chain[0], 1)
  const r = await render(<GoalsScreen tab="stats" stat={top} />)
  // Unfold A, B, C, D in turn.
  for (const id of chain) {
    await waitFor(() => !!q(`[data-unfold-member="${id}"]`), 'the chevron')
    await click(q(`[data-unfold-member="${id}"]`)!)
    await waitFor(() => !!q(`[data-member-parts="${id}"]`), 'unfolded')
  }
  const indented = (id: string) => q(`[data-member-parts="${id}"]`)!.className.includes('ms-9')
  expect(chain.map(indented)).toEqual([true, true, true, false])
  await r.unmount()
})

it('lists every action that moved a stat, however small, and no Other: the rows add up to the change (stat-no-other)', async () => {
  const fitness = await createStat({ title: 'Fitness', baseline: 60 })
  const names = ['Stretch', 'Walk', 'Stairs']
  for (const title of names) {
    const a = await createActivity({ title, unit: '', serving: 1 })
    await addStatEffect(fitness, { kind: 'activity', id: a }, { trigger: '', amount: 0.3 })
    await logActivity(a, undefined, {})
  }
  const r = await render(<GoalsScreen tab="stats" stat={fitness} />)
  await waitFor(() => !!q('[data-period-name]'), 'the breakdown')
  await click(within(document.body).getByRole('radio', { name: 'Day' }))
  await waitFor(() => document.querySelectorAll('[data-period-part]').length === 3, 'a row for each action')
  const rows = [...document.querySelectorAll('[data-period-part]')].map((el) => el.textContent)
  for (const n of names) expect(rows).toContain(`${n}+0.3`)
  expect(q('[data-period-part="other"]')).toBeNull()
  expect(document.body.textContent).not.toContain('Other')
  const num = (el: Element | null) => Number((el?.textContent ?? '0').replace('−', '-'))
  const drift = num(q('[data-period-drift] span:last-child'))
  expect(Math.round((0.9 + drift) * 10) / 10).toBe(num(q('[data-period-change] span:last-child')))
  await r.unmount()
})

it('keeps an action whose share rounds to nothing (stat-no-other)', async () => {
  const fitness = await createStat({ title: 'Fitness', baseline: 60 })
  for (const title of ['Stretch', 'Walk']) {
    const a = await createActivity({ title, unit: '', serving: 1 })
    await addStatEffect(fitness, { kind: 'activity', id: a }, { trigger: '', amount: 0.04 })
    await logActivity(a, undefined, {})
  }
  const r = await render(<GoalsScreen tab="stats" stat={fitness} />)
  await waitFor(() => !!q('[data-period-name]'), 'the breakdown')
  await click(within(document.body).getByRole('radio', { name: 'Day' }))
  await waitFor(() => document.querySelectorAll('[data-period-part]').length === 2, 'a row for each action')
  // 0.08 in all shows as 0.1: one row takes the tenth, the other keeps its place at 0.
  const values = [...document.querySelectorAll('[data-period-part] .tabular-nums')].map((el) => el.textContent).sort()
  expect(values).toEqual(['+0.1', '0'])
  await r.unmount()
})

it('the Stats tab shows a change to tenths, like the breakdown it opens to (stat-no-other)', () => {
  expect(changeText(0.9)).toBe('+0.9')
  expect(changeText(-0.44)).toBe('−0.4')
  expect(changeText(4)).toBe('+4')
  expect(changeText(0.04)).toBeNull()
})

it('a composite names a member that started in the period, not as drift (stat-no-other)', async () => {
  const month = Date.now() - 40 * 86_400_000
  const old = await createStat({ title: 'Sleep', baseline: 50 }, month)
  const fresh = await createStat({ title: 'Diet', baseline: 80 })
  const health = await createStat({ title: 'Health', kind: 'composite' }, month)
  await addStatMember(health, old, 1)
  await addStatMember(health, fresh, 1)
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => !!within(document.body).queryByRole('button', { name: 'What moved Health' }), 'the row')
  await click(within(document.body).getByRole('button', { name: 'What moved Health' }))
  await waitFor(() => !!q('[data-stat-breakdown]'), 'the breakdown')
  const line = q('[data-stat-breakdown]')!.textContent!
  expect(line).not.toContain('Drift')
  expect(line).toMatch(/^New members \+\d/)
  await r.unmount()
})

it('a composite whose only member began this period shows no invented fading (stat-no-other)', async () => {
  const run = await createActivity({ title: 'Run', unit: '', serving: 1 })
  const fitness = await createStat({ title: 'Fitness', baseline: 50 })
  await addStatEffect(fitness, { kind: 'activity', id: run }, { trigger: '', amount: 10 })
  await logActivity(run, undefined, {})
  const health = await createStat({ title: 'Health', kind: 'composite' })
  await addStatMember(health, fitness, 1)
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => !!within(document.body).queryByRole('button', { name: 'What moved Health' }), 'the row')
  await click(within(document.body).getByRole('button', { name: 'What moved Health' }))
  await waitFor(() => !!q('[data-stat-breakdown]'), 'the breakdown')
  expect(q('[data-stat-breakdown]')!.textContent).toBe('No change')
  await r.unmount()
})

it('a composite whose only member began yesterday credits today\'s action to it (stat-no-other)', async () => {
  const yesterday = Date.now() - 86_400_000
  const run = await createActivity({ title: 'Run', unit: '', serving: 1 })
  const fitness = await createStat({ title: 'Fitness', baseline: 50 }, yesterday)
  await addStatEffect(fitness, { kind: 'activity', id: run }, { trigger: '', amount: 10 })
  await logActivity(run, undefined, {})
  const health = await createStat({ title: 'Health', kind: 'composite' }, yesterday)
  await addStatMember(health, fitness, 1)
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => !!within(document.body).queryByRole('button', { name: 'What moved Health' }), 'the row')
  await click(within(document.body).getByRole('button', { name: 'What moved Health' }))
  await waitFor(() => !!q('[data-stat-breakdown]'), 'the breakdown')
  const line = q('[data-stat-breakdown]')!.textContent!
  expect(line).toMatch(/^Run \(Fitness\) \+\d/)
  expect(line).not.toMatch(/New members|Drift/)
  await r.unmount()
})

it("a composite's radar keeps a part without a reading, at the centre (stat-radar)", async () => {
  const a = await createStat({ title: 'Sleep', baseline: 60 })
  const b = await createStat({ title: 'Food', baseline: 60 })
  const unread = await createStat({ title: 'Balance', kind: 'measured' })
  const c = await createStat({ title: 'Health', kind: 'composite' })
  for (const p of [a, b, unread]) await addStatMember(c, p, 1)
  const r = await render(<GoalsScreen tab="stats" stat={c} />)
  await waitFor(() => document.querySelectorAll('[data-stat-radar] [data-radar-stat]').length === 3, 'three spokes')
  const spoke = q(`[data-radar-spoke="${unread}"]`)!
  expect([spoke.getAttribute('x2'), spoke.getAttribute('y2')].map(Number)).toEqual([0, 0])
  await r.unmount()
})

it('a full radar names its 12 stats at their tips; past 12, the rest are counted (stat-radar, radar-labels)', async () => {
  const ids = []
  for (let i = 0; i < 13; i++) ids.push(await createStat({ title: `A rather long stat name number ${i + 1}`, baseline: 50 }))
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => document.querySelectorAll('[data-stat-radar] > div > [data-radar-stat]').length === 12, 'the labels')
  expect(document.querySelectorAll('[data-radar-score]')).toHaveLength(12)
  // Twelve tips sit closer than a tap target is tall: the labels are text, not buttons (radar-labels).
  expect(document.querySelectorAll('[data-stat-radar] button')).toHaveLength(0)
  // Twelve tips are closer than two lines are tall: a long name is cut on one line, within the room to the card's edge.
  expect(q('[data-radar-stat] span')!.className).toContain('truncate')
  expect(q<HTMLElement>('[data-radar-stat]')!.style.maxWidth).toMatch(/%$/)
  expect(q('[data-stat-radar]')!.textContent).toContain('1 more stat in the list')
  await r.unmount()
})
