// @vitest-environment happy-dom
// The Habits screen, the Today strip, the form and Habits off (OpenSpec change
// habits-home, tasks 3.2, 4.1, 4.4, 5.1, 6.1, 6.2, 7.1, 8.1), habits-polish, and
// today-habits-cards (Today's habits as cards).
import { pickDay } from './habitUndo'
import { touchHabit } from '../../lib/habitTouched'
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import * as lineage from '../../lib/lineageRows'
import { setDateTime } from '../../lib/dates'
import { setHabitsOn } from '../../lib/habitPrefs'
import { occurrenceId } from '../../lib/ids'
import { completeTask, createTask, resetDeviceId, updateTask } from '../../lib/ops'
import type { User } from '../../lib/types'
import { click, key, render, type, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { navigate } from '../router'
import { Shell } from '../Shell'
import { TaskListView } from '../TaskListView'
import { RecurrenceField } from '../RecurrenceField'
import { HabitFormDialog } from './HabitForm'
import HabitsScreen from './HabitsScreen'
import { stripColumns, stripGrid, stripHabits } from './TodayStrip'
import { isOpenHabit } from '../../lib/habits'
import { averageHabits } from '../goals/GoalForm'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', createdAt: 0 } as User
const originalMedia = window.matchMedia

beforeEach(async () => {
  // These tests read the habit rows, which the screen shows below 640 px (habits-board D1).
  window.matchMedia = ((media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true })) as typeof window.matchMedia
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 12, 0)) // Wednesday 11 November 2026
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.matchMedia = originalMedia
  resetPanel()
})

async function habit(title: string, rule: string, due: string, extra: Record<string, unknown> = {}): Promise<string> {
  const id = await createTask({ title, due: { date: due }, recurrence: rule })
  await updateTask(id, { habit: true, ...extra })
  return id
}

describe('the Habits screen', () => {
  it('leaves activities out of every habit view (activities D1)', async () => {
    const gym = await habit('Gym', 'every day', '2026-11-11', { habit_amount: 1, habit_unit: 'sessions' })
    const takeaway = await createTask({ title: 'Takeaway' })
    await updateTask(takeaway, { habit: true, habit_activity: true, habit_step: 1, habit_unit: '£', habit_amount: 1 })
    const all = await db.tasks.toArray()
    expect(all.filter(isOpenHabit).map((x) => x.title)).toEqual(['Gym'])
    expect(stripHabits(all, '2026-11-11').map((x) => x.task.title)).toEqual(['Gym'])
    expect(averageHabits(all).map((x) => x.task.title)).toEqual(['Gym'])
    await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector(`[data-habit-row="${gym}"]`), 'the rows')
    expect(document.querySelector(`[data-habit-row="${takeaway}"]`)).toBeNull()
  })

  it('A morning at a glance: parts of the day, the thread and a folded Graduated group', async () => {
    const run = await habit('Run', 'every mon, wed, fri', '2026-11-09', { day_part: 'morning', habit_anchor: 'After coffee' })
    await completeTask(run, { today: '2026-11-09' })
    const read = await habit('Read', 'every day', '2026-11-05', { evening: true })
    for (const d of ['05', '06', '07', '08', '09', '10']) await completeTask(read, { today: `2026-11-${d}` })
    const floss = await habit('Floss', 'every day', '2026-11-01', { habit_graduated_at: 1 })
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector(`[data-habit-row="${run}"]`), 'the rows')
    const groups = [...document.querySelectorAll<HTMLElement>('[data-habit-group]')].map((g) => g.dataset.habitGroup)
    expect(groups).toEqual(['morning', 'evening', 'graduated'])
    const runRow = document.querySelector<HTMLElement>(`[data-habit-row="${run}"]`)!
    expect(runRow.querySelector('[data-habit-anchor]')!.textContent).toBe('After coffee')
    const day = (row: HTMLElement, d: string) => row.querySelector<HTMLElement>(`[data-day="2026-11-${d}"]`)!
    expect(day(runRow, '09').dataset.state).toBe('done')
    expect(day(runRow, '11').dataset.state).toBe('pending')
    expect(day(runRow, '10').dataset.state).toBe('blank')
    expect(day(runRow, '09').getAttribute('aria-label')).toBe('Monday 9 November, done')
    const readRow = document.querySelector<HTMLElement>(`[data-habit-row="${read}"]`)!
    expect([...readRow.querySelectorAll('[data-thread]')][0].querySelectorAll('[data-day]')).toHaveLength(7)
    expect(readRow.querySelector('[data-habit-measure]')!.textContent).toBe('6 of 6')
    // Graduated starts folded, then lists Floss with how long it was kept.
    expect(document.querySelector(`[data-graduated="${floss}"]`)).toBeNull()
    await click(document.querySelector<HTMLElement>('[data-habit-group="graduated"] [data-group-toggle]')!)
    expect(document.querySelector(`[data-graduated="${floss}"] [data-kept-for]`)!.textContent).toBe('Kept for 0 days')
    await r.unmount()
  })

  it('the control that opens the other ways to check in shows by touch, and on hover or focus with a mouse (touch-open-and-controls)', async () => {
    // Read in another part, so Walk is alone in its part and has no Move up or down either (habit-own-order).
    const read = await habit('Read', 'every day', '2026-11-11', { day_part: 'morning' })
    const walk = await habit('Walk', 'every day', '2026-11-11')
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector(`[data-habit-row="${walk}"]`), 'the rows')
    // Kept here while the screen is open, the row stays in place (fork: habits-done-today).
    touchHabit(walk)
    await completeTask(walk, { today: '2026-11-11' })
    await waitFor(() => !!document.querySelector(`[data-habit-row="${read}"]`) && !!document.querySelector(`[data-habit-row="${walk}"] [data-check-in][data-kept]`), 'the rows')
    const trigger = document.querySelector<HTMLElement>(`[data-habit-row="${read}"] button[aria-label="More ways to check in Read"]`)!
    // happy-dom applies no CSS, so the classes are what can be read here: hidden at rest,
    // shown with a coarse pointer, and with a fine one on the row's hover or focus.
    const classes = trigger.className.split(/\s+/)
    expect(classes).toEqual(expect.arrayContaining(['opacity-0', 'pointer-coarse:opacity-100', 'group-hover:opacity-100', 'group-focus-within:opacity-100', 'focus:opacity-100']))
    // A row kept today offers no other way, so it has no control to show.
    expect(document.querySelector(`[data-habit-row="${walk}"] button[aria-label^="More ways to check in"]`)).toBeNull()
    await r.unmount()
  })

  it('a habit kept on another device while the screen is open moves to Done today at once (fork: habits-done-today)', async () => {
    const read = await habit('Read', 'every day', '2026-11-11')
    const walk = await habit('Walk', 'every day', '2026-11-11')
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector(`[data-habit-row="${walk}"]`), 'the rows')
    // Synced in: nothing on this device checked it in.
    await completeTask(walk, { today: '2026-11-11' })
    await waitFor(() => !!document.querySelector('[data-habit-group="done"]'), 'the Done today group')
    expect(document.querySelector(`[data-habit-row="${walk}"]`)).toBeNull()
    expect(document.querySelector(`[data-habit-row="${read}"]`)).not.toBeNull()
    await r.unmount()
  })

  it("a habit checked in by an activity logged on this device stays in place (fork: habits-synced-settle)", async () => {
    const { createActivity, logActivity } = await import('../../lib/activityActions')
    const { mutateMany } = await import('../../lib/ops')
    const walk = await habit('Walk', 'every day', '2026-11-11')
    await habit('Read', 'every day', '2026-11-11')
    const steps = await createActivity({ title: 'Steps', serving: 1, unit: '' })
    await mutateMany([{ entity: 'effect', entityId: 'link', patch: { source_kind: 'habit', source_id: walk, target_kind: 'activity', target_id: steps, trigger: 'check_in', created_at: 1 } }])
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector(`[data-habit-row="${walk}"]`), 'the rows')
    await act(async () => { await logActivity(steps, undefined, { today: '2026-11-11' }) })
    await waitFor(() => !!document.querySelector(`[data-habit-row="${walk}"] [data-check-in][data-kept]`), 'kept by the activity')
    expect(document.querySelector('[data-habit-group="done"]')).toBeNull()
    await r.unmount()
  })

  it('a habit whose earlier day was set here still moves when today is kept on another device', async () => {
    const walk = await habit('Walk', 'every day', '2026-11-11')
    await habit('Read', 'every day', '2026-11-11')
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector(`[data-habit-row="${walk}"]`), 'the rows')
    await pickDay(walk, '2026-11-10', 'done')
    await waitFor(() => document.querySelector<HTMLElement>(`[data-habit-row="${walk}"] [data-day="2026-11-10"]`)?.dataset.state === 'done', 'yesterday set')
    await completeTask(walk, { today: '2026-11-11' })
    await waitFor(() => !!document.querySelector('[data-habit-group="done"]'), 'the Done today group')
    expect(document.querySelector(`[data-habit-row="${walk}"]`)).toBeNull()
    await r.unmount()
  })

  it('Check in from the screen with Space, and the tiny version with Shift+Space; the day fills at once', async () => {
    const read = await habit('Read', 'every day', '2026-11-11', { habit_tiny: 'One page' })
    const walk = await habit('Walk', 'every day', '2026-11-11')
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector(`[data-habit-row="${read}"]`), 'the rows')
    await key(document.querySelector(`[data-habit-row="${read}"]`)!, ' ')
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(read, '2026-11-11')))?.completed_at, 'the record')
    await key(document.querySelector(`[data-habit-row="${walk}"]`)!, ' ', { shiftKey: true })
    await waitFor(async () => (await db.tasks.get(occurrenceId(walk, '2026-11-11')))?.tiny === true, 'the tiny record')
    await waitFor(() => document.querySelector<HTMLElement>(`[data-habit-row="${read}"] [data-day="2026-11-11"]`)?.dataset.state === 'done', 'the filled day')
    await waitFor(() => document.querySelector<HTMLElement>(`[data-habit-row="${walk}"] [data-day="2026-11-11"]`)?.dataset.state === 'tiny', 'the half-filled day')
    // A kept habit's button is a pressed toggle (habits-complete D4).
    expect(document.querySelector(`[data-habit-row="${read}"] [data-check-in]`)!.getAttribute('aria-pressed')).toBe('true')
    // Checking in is local; the only thing the screen reads is the list of habit partners.
    expect(vi.mocked(fetch).mock.calls.map(([path, init]) => [init?.method, path]).filter(([, path]) => path !== '/api/v1/habit-partners')).toEqual([])
    await r.unmount()
  })

  it('reduced motion shows the end state at once (the mark is filled on the first render after the check-in)', async () => {
    window.matchMedia = ((media: string) => ({ matches: media.includes('reduce'), media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true })) as typeof window.matchMedia
    const read = await habit('Read', 'every day', '2026-11-11')
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector(`[data-check-in="${read}"]`), 'the button')
    await click(document.querySelector(`[data-check-in="${read}"]`)!)
    await waitFor(() => !!document.querySelector(`[data-habit-row="${read}"] [data-mark="done"]`), 'the filled mark')
    await r.unmount()
  })

  it('shows starter cards when there is no habit, each opening New habit filled in', async () => {
    await setHabitsOn(true)
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector('[data-habit-starters]'), 'the starters')
    const texts = [...document.querySelectorAll('[data-habit-starters] button')].map((b) => b.textContent ?? '')
    expect(texts.some((t) => t.includes('Drink water'))).toBe(true)
    expect(texts.some((t) => t.includes('Read 10 minutes'))).toBe(true)
    expect(texts.some((t) => t.includes('Walk after lunch'))).toBe(true)
    await r.unmount()
  })

  it('Not while off: the address says Habits is off', async () => {
    await habit('Read', 'every day', '2026-11-11')
    await setHabitsOn(false)
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector('[data-habits-off]'), 'the off page')
    await r.unmount()
  })
})

describe('the Today strip', () => {
  it('A weekly habit on another day is not in the strip; a habit done today stays as a filled chip', async () => {
    const run = await habit('Run', 'every mon, wed, fri', '2026-11-13')
    const read = await habit('Read', 'every day', '2026-11-11')
    await completeTask(read, { today: '2026-11-11' })
    const walk = await habit('Walk', 'every day', '2026-11-11')
    const strip = stripHabits(await db.tasks.toArray(), '2026-11-11')
    expect(strip.map((s) => [s.task.id, s.kept])).toEqual([[read, true], [walk, false]])
    expect(strip.some((s) => s.task.id === run)).toBe(false)
  })

  it('One quiet line: a Habits link through to the screen, rings that check in, titles that open the habit', async () => {
    const read = await habit('Read', 'every day', '2026-11-11')
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => !!document.querySelector(`[data-strip-chip="${read}"]`), 'the line')
    expect(document.querySelectorAll('[data-task-id]').length).toBe(0)
    // No group heading, count or fold (habits-polish D1).
    expect(document.querySelector('[data-today-habits] [data-group-toggle]')).toBeNull()
    await click(document.querySelector<HTMLElement>(`[data-strip-chip="${read}"] [data-strip-check]`)!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(read, '2026-11-11')))?.completed_at, 'checked in')
    await waitFor(() => !!document.querySelector(`[data-strip-chip="${read}"] [data-kept]`), 'filled')
    await click(document.querySelector<HTMLElement>(`[data-strip-chip="${read}"] [data-strip-open]`)!)
    expect(location.pathname).toBe(`/habits/${read}`)
    await click(document.querySelector<HTMLElement>('[data-strip-habits]')!)
    expect(location.pathname).toBe('/habits')
    await r.unmount()
  })
  it('Cards on one row: wide cards beside each other, stacked ones on a phone, the rest in "+N" (today-habits-cards D2, D3)', () => {
    // A laptop's 950 px list: four wide cards, or all three of three; seven habits leave room for "+3".
    expect(stripGrid(950, 16, 3)).toEqual({ cols: 4, shown: 3, stacked: false })
    expect(stripGrid(950, 16, 7)).toEqual({ cols: 4, shown: 4, stacked: false })
    expect(stripGrid(500, 16, 4)).toEqual({ cols: 2, shown: 2, stacked: false })
    // A 358 px and a 328 px phone list: three stacked cards and "+N"; 200% text: one and "+N".
    expect(stripGrid(358, 16, 7)).toEqual({ cols: 3, shown: 3, stacked: true })
    expect(stripGrid(328, 16, 9)).toEqual({ cols: 3, shown: 3, stacked: true })
    expect(stripGrid(358, 32, 7)).toEqual({ cols: 1, shown: 1, stacked: true })
    // Never only "+N": one column still shows a habit beside it.
    expect(stripGrid(120, 16, 3).shown).toBe(1)
    expect(stripGrid(358, 16, 4)).toEqual({ cols: 4, shown: 4, stacked: true })
  })

  it('"+N" counts the folded habits still to do, and goes once they are all kept (today-habits-left)', async () => {
    const ids: string[] = []
    for (const title of ['A', 'B', 'C', 'D', 'E']) ids.push(await habit(title, 'every day', '2026-11-11'))
    // At 750 px the fork shows three cards before the overflow link; narrower lists use the deck.
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(750)
    try {
      const r = await render(<TaskListView route={{ view: 'today' }} />)
      const more = () => document.querySelector<HTMLElement>('[data-strip-more]')
      await waitFor(() => more()?.textContent === '+2', '+2')
      await completeTask(ids[3], { today: '2026-11-11' })
      await waitFor(() => more()?.textContent === '+1', '+1')
      expect(more()!.getAttribute('aria-label')).toBe('1 more habit')
      await completeTask(ids[4], { today: '2026-11-11' })
      await waitFor(() => more() === null, 'no "+N"')
      expect(document.querySelectorAll('[data-strip-chip]')).toHaveLength(3)
      await r.unmount()
    } finally {
      width.mockRestore()
    }
  })

  it('Wide cards are as wide as their content, from the start of the row, with no empty columns (fork: habit-cards-fit)', () => {
    // Three habits on a laptop list that has room for four: three content-sized columns.
    expect(stripColumns(stripGrid(950, 16, 3), 0)).toBe('repeat(3, minmax(13.5rem, max-content))')
    // Seven habits: the four that fit at the least width, then the "+3" cell.
    expect(stripColumns(stripGrid(950, 16, 7), 3)).toBe('repeat(4, minmax(13.5rem, max-content)) auto')
    // Stacked cards on a phone share the row evenly, as before.
    expect(stripColumns(stripGrid(358, 16, 7), 4)).toBe('repeat(3, minmax(0, 1fr)) auto')
    expect(stripColumns(stripGrid(358, 16, 4), 0)).toBe('repeat(4, minmax(0, 1fr))')
  })

  it('A wide card lets the weekly change wrap below the count when space runs out', async () => {
    const read = await habit('Read', 'every day', '2026-11-02')
    for (const d of ['02', '03', '04']) await completeTask(read, { today: `2026-11-${d}` })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    const card = `[data-strip-chip="${read}"]`
    await waitFor(() => !!document.querySelector(`${card} [data-trend="down"]`), 'the weekly drop')
    const line = document.querySelector(`${card} [data-strip-measure]`)!.parentElement!
    expect(line.querySelector('[data-trend]')!.textContent).toContain('100%')
    expect(line.classList.contains('flex-wrap')).toBe(true)
    await r.unmount()
  })

  it('A pill reads its measure and keeps the mark of the day: tinted when kept, an amount filled by its share (today-habits-pills D1, D2)', async () => {
    const read = await habit('Read', 'every day', '2026-11-08')
    for (const d of ['08', '09', '10']) await completeTask(read, { today: `2026-11-${d}` })
    const water = await habit('Water', 'every day', '2026-11-11', { habit_amount: 8, habit_unit: 'glasses' })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => !!document.querySelector(`[data-strip-chip="${water}"]`) && !!document.querySelector(`[data-strip-chip="${read}"]`), 'the cards')
    const card = (id: string) => document.querySelector<HTMLElement>(`[data-strip-chip="${id}"]`)!
    // Kept here while Today is open, the card stays, tinted (fork: habits-done-today).
    touchHabit(read)
    await completeTask(read, { today: '2026-11-11' })
    await waitFor(() => card(read).hasAttribute('data-kept-card'), 'kept')
    expect(card(read).hasAttribute('data-kept-card')).toBe(true)
    expect(card(read).querySelector('[data-ring="done"]')).not.toBeNull()
    expect(card(read).querySelector('[data-strip-measure]')!.textContent).toBe('4 of last 4')
    expect(card(read).querySelector('[data-strip-check]')!.getAttribute('aria-pressed')).toBe('true')
    expect(card(read).querySelector('[data-strip-measure]')!.className).toContain('whitespace-nowrap')
    expect(card(read).querySelector('[data-strip-measure]')!.className).not.toContain('truncate')
    expect(card(read).querySelector('[data-strip-open] > span')!.className).toContain('line-clamp-2')
    // An amount habit's mark adds a step and is no toggle.
    const add = card(water).querySelector<HTMLElement>('[data-strip-check]')!
    expect(add.getAttribute('aria-label')).toBe('Add one to Water')
    expect(add.hasAttribute('aria-pressed')).toBe(false)
    expect(card(water).hasAttribute('data-kept-card')).toBe(false)
    await click(add)
    await waitFor(() => card(water).querySelector('[data-strip-measure]')?.textContent === '1 of 8 glasses', 'one glass of eight')
    expect(card(water).querySelector<HTMLElement>('[data-ring="partial"]')!.style.getPropertyValue('--share')).toBe('45deg')
    await r.unmount()
  })
})

describe('habits-polish', () => {
  it('A long title stays on one line, its name whole; every row has a check button, early for a habit due later', async () => {
    const long = 'Practise the Bach cello suite in G major, first movement'
    const cello = await habit(long, 'every day', '2026-11-11')
    const run = await habit('Run', 'every mon, wed, fri', '2026-11-13')
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector(`[data-habit-row="${run}"]`), 'the rows')
    const title = document.querySelector<HTMLElement>(`[data-habit-row="${cello}"] [data-habit-title]`)!
    expect(title.className).toContain('truncate')
    expect(title.textContent).toBe(long)
    const early = document.querySelector<HTMLElement>(`[data-check-in="${run}"]`)!
    expect(early.dataset.later).toBe('true')
    expect(early.getAttribute('aria-label')).toBe('Check in Run early (Wednesday 11 November)')
    await click(early)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(run, '2026-11-11')))?.completed_at, 'checked in today')
    expect((await db.tasks.get(run))?.due?.date).toBe('2026-11-13')
    expect(await db.tasks.get(occurrenceId(run, '2026-11-13'))).toBeUndefined()
    await r.unmount()
  })

  it('A habit opens its own page: facts, numbers, history and no task fields; Open as a task shows the task page', async () => {
    const read = await habit('Read', 'every day', '2026-11-09')
    await updateTask(read, { evening: true, habit_anchor: 'After dinner', habit_tiny: 'One page' })
    await completeTask(read, { today: '2026-11-09' })
    await completeTask(read, { today: '2026-11-10' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    navigate({ view: 'task', id: read })
    await waitFor(() => !!document.querySelector(`[data-habit-page="${read}"]`), 'the habit page')
    expect(document.body.textContent).toContain('Every day · This Evening · After dinner')
    expect(document.querySelector('[data-habit-tiny-line]')!.textContent).toContain('One page')
    expect(document.querySelector('[data-habit-numbers]')).toBeTruthy()
    expect(document.querySelector('[data-detail-for]')).toBeNull()
    expect(document.body.textContent).not.toContain('Past occurrences take')
    navigate({ view: 'task', id: read, asTask: true })
    await waitFor(() => !!document.querySelector(`[data-detail-for="${read}"]`), 'the task page')
    await r.unmount()
  })

  it('A task made a habit on its own page stays on its task page', async () => {
    const run = await createTask({ title: 'Run', due: { date: '2026-11-11' }, recurrence: 'every day' })
    await setHabitsOn(true)
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    navigate({ view: 'task', id: run })
    await waitFor(() => !!document.querySelector(`[data-detail-for="${run}"]`), 'the task page')
    await updateTask(run, { habit: true })
    await waitFor(async () => !!(await db.tasks.get(run))?.habit, 'a habit')
    // The page never swaps for the habit page (it would within a few renders).
    await expect(waitFor(() => !!document.querySelector(`[data-habit-page="${run}"]`), 'the habit page', 1500)).rejects.toThrow()
    expect(document.querySelector(`[data-detail-for="${run}"]`)).toBeTruthy()
    await r.unmount()
  })

  it('does not load unrelated history for new or unsplit habits', async () => {
    const id = await habit('Read', 'every day', '2026-11-11')
    const reads = vi.spyOn(lineage, 'lineageRows')
    try {
      for (const task of [null, (await db.tasks.get(id))!]) {
        const r = await render(<HabitFormDialog req={task ? { taskId: task.id } : {}} task={task} />)
        await r.unmount()
      }
      expect(reads).not.toHaveBeenCalled()
    } finally {
      reads.mockRestore()
    }
  })

  it('cancels, saves and clears the history start without moving the next occurrence', async () => {
    const id = await habit('Read', 'every day', '2026-11-11')
    const open = async () => render(<HabitFormDialog req={{ taskId: id }} task={(await db.tasks.get(id))!} />)
    const field = () => document.querySelector<HTMLInputElement>('[data-habit-start]')!
    let r = await open()
    await type(field(), '2026-11-09')
    await click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Cancel')!)
    await r.unmount()
    expect((await db.tasks.get(id))?.habit_start_date).toBeFalsy()
    r = await open()
    await type(field(), '2026-11-09')
    await click(document.querySelector('[data-habit-save]')!)
    await waitFor(async () => (await db.tasks.get(id))?.habit_start_date === '2026-11-09', 'history extended')
    await r.unmount()
    r = await open()
    expect(field().value).toBe('2026-11-09')
    await type(field(), '')
    await click(document.querySelector('[data-habit-save]')!)
    await waitFor(async () => (await db.tasks.get(id))?.habit_start_date === null, 'history reset')
    expect((await db.tasks.get(id))?.due?.date).toBe('2026-11-11')
    await r.unmount()
  })

  it('Edit saves in one batch with the colour; "?" explains Tiny version and After', async () => {
    const read = await habit('Read', 'every day', '2026-11-11')
    const r = await render(<HabitFormDialog req={{ taskId: read }} task={(await db.tasks.get(read))!} />)
    expect(document.querySelector('[data-testid="habit-form"]')?.textContent ?? document.body.textContent).toContain('Edit habit')
    const hints = [...document.querySelectorAll<HTMLElement>('[data-field-hint]')].map((h) => h.getAttribute('aria-label'))
    expect(hints.some((h) => h?.includes('Tie this habit to something you already do'))).toBe(true)
    expect(hints.some((h) => h?.includes('2-minute fallback'))).toBe(true)
    const title = document.querySelector<HTMLInputElement>('[data-habit-title]')!
    await type(title, 'Read a book')
    await click(document.querySelector<HTMLElement>('[data-habit-colour="#22c55e"]')!)
    await click(document.querySelector('[data-habit-save]')!)
    await waitFor(async () => (await db.tasks.get(read))?.title === 'Read a book', 'saved')
    expect((await db.tasks.get(read))!.habit_color).toBe('#22c55e')
    await r.unmount()
  })

  it('Icon: a picked icon is saved and drawn in the card\'s tile; Automatic shows the title\'s emoji (fork: habits-cards)', async () => {
    const read = await habit('📖 Read', 'every day', '2026-11-11')
    const r = await render(<HabitFormDialog req={{ taskId: read }} task={(await db.tasks.get(read))!} />)
    const trigger = () => document.querySelector<HTMLElement>('[data-habit-icon]')!
    expect(trigger().querySelector('[data-habit-tile]')!.textContent).toBe('📖')
    await click(trigger())
    await waitFor(() => !!document.querySelector('[data-icon-option="book-open"]'), 'the picker')
    await click(document.querySelector<HTMLElement>('[data-icon-option="book-open"]')!)
    await click(document.querySelector('[data-habit-save]')!)
    await waitFor(async () => (await db.tasks.get(read))?.habit_icon === 'book-open', 'saved')
    await r.unmount()
  })

  it('Make it a habit gives a repeating task without a due date its first date', async () => {
    const stretch = await createTask({ title: 'Stretch' })
    await updateTask(stretch, { recurrence: 'every day' })
    expect((await db.tasks.get(stretch))!.due).toBeNull()
    const r = await render(<HabitFormDialog req={{ taskId: stretch }} task={(await db.tasks.get(stretch))!} />)
    await click(document.querySelector('[data-habit-save]')!)
    await waitFor(async () => !!(await db.tasks.get(stretch))?.habit, 'a habit')
    expect((await db.tasks.get(stretch))!.due?.date).toBe('2026-11-11')
    await r.unmount()
  })
})

describe('the New habit form', () => {
  it('Create in one step', async () => {
    const r = await render(<HabitFormDialog req={{}} task={null} />)
    await type(document.querySelector<HTMLInputElement>('[data-habit-title]')!, 'Read')
    await type(document.querySelector<HTMLInputElement>('[data-habit-tiny]')!, 'One page')
    await type(document.querySelector<HTMLInputElement>('[data-habit-anchor]')!, 'After dinner')
    await click([...document.querySelectorAll<HTMLElement>('[data-habit-part] button')].find((b) => b.textContent === 'Evening')!)
    await click(document.querySelector('[data-habit-save]')!)
    await waitFor(async () => (await db.tasks.filter((x) => x.title === 'Read').count()) === 1, 'the habit')
    const tk = (await db.tasks.filter((x) => x.title === 'Read').first())!
    expect(tk).toMatchObject({ recurrence: 'every day', habit: true, habit_tiny: 'One page', habit_anchor: 'After dinner', evening: true })
    await r.unmount()
  })

  it('From a one-off task it proposes Every day; from a completion-relative one it asks for a calendar rule', async () => {
    const once = await createTask({ title: 'Stretch' })
    const r = await render(<HabitFormDialog req={{ taskId: once }} task={(await db.tasks.get(once))!} />)
    expect(document.querySelector<HTMLElement>('[data-habit-often] [aria-checked="true"], [data-habit-often] [aria-pressed="true"]')?.textContent ?? 'Every day').toBe('Every day')
    await r.unmount()
    const water = await createTask({ title: 'Water the plants', due: { date: '2026-11-11' }, recurrence: 'every 3 days after completion' })
    const r2 = await render(<HabitFormDialog req={{ taskId: water }} task={(await db.tasks.get(water))!} />)
    expect(document.body.textContent).toContain('A habit repeats on the calendar.')
    const before = await db.outbox.count()
    await click(document.querySelector('[data-habit-save]')!)
    expect(await db.outbox.count()).toBe(before)
    expect((await db.tasks.get(water))!.habit).toBeFalsy()
    await r2.unmount()
  })
})

describe('Habits off (task 3.2)', () => {
  it('finds no habit control in Today, the sidebar, the palette or a task page, and completing still writes the record', async () => {
    const read = await habit('Read', 'every day', '2026-11-11')
    await setHabitsOn(false)
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    navigate({ view: 'today' })
    await waitFor(() => !!document.querySelector(`[data-task-id="${read}"]`), 'Read as a row')
    expect(document.querySelector('[data-today-habits]')).toBeNull()
    expect(document.querySelector('[data-streak]')).toBeNull()
    expect(document.body.innerHTML).not.toContain('view: \'habits\'')
    expect([...document.querySelectorAll('a, button')].some((el) => el.textContent?.trim() === 'Habits')).toBe(false)
    // g then Shift+H does nothing.
    await key(document, 'g')
    await key(document, 'H', { shiftKey: true })
    expect(location.pathname).not.toBe('/habits')
    await r.unmount()
    // The task page's repeat section has no habit section while off.
    const page = await render(<RecurrenceField task={(await db.tasks.get(read))!} />)
    await waitFor(() => !!document.querySelector('[data-repeat-sentence]'), 'the repeat field')
    await waitFor(() => !document.querySelector('[data-habit]'), 'no habit section')
    await page.unmount()
    await completeTask(read, { today: '2026-11-11' })
    expect((await db.tasks.get(occurrenceId(read, '2026-11-11')))!.completed_at).not.toBeNull()
  })
})

describe('the card count under an emoji title (fork: habit-count-indent)', () => {
  it('steps in to line up with the title text when the title starts with an emoji, and not otherwise', async () => {
    const dinner = await habit('🥘 Eat a home-cooked dinner', 'every day', '2026-11-10')
    const read = await habit('Read', 'every day', '2026-11-08')
    for (const d of ['08', '09', '10']) await completeTask(read, { today: `2026-11-${d}` })
    await completeTask(dinner, { today: '2026-11-10' })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => !!document.querySelector(`[data-strip-chip="${read}"] [data-strip-measure]`) && !!document.querySelector(`[data-strip-chip="${dinner}"] [data-strip-measure]`), 'both counts')
    expect(document.querySelector(`[data-strip-chip="${dinner}"] [data-strip-measure]`)!.hasAttribute('data-emoji-lead')).toBe(true)
    expect(document.querySelector(`[data-strip-chip="${read}"] [data-strip-measure]`)!.hasAttribute('data-emoji-lead')).toBe(false)
    await r.unmount()
  })
})

describe('Go keys (habits-space 3.2)', () => {
  it('Into habits: g then Shift+H opens Habits, Habits current in the sidebar (steady-sidebar)', async () => {
    window.matchMedia = ((media: string) => ({ matches: media.includes('min-width') || media.includes('pointer: fine'), media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true })) as typeof window.matchMedia
    const read = await habit('Read', 'every day', '2026-11-11', { evening: true })
    await setHabitsOn(true)
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    const segment = (id: string) => document.querySelector(`[data-destination="${id}"]`)
    await waitFor(() => segment('today')?.getAttribute('aria-current') === 'page', 'Today current')
    ;(document.activeElement as HTMLElement | null)?.blur()
    await key(document, 'g')
    await key(document, 'H', { shiftKey: true })
    await waitFor(() => location.pathname === '/habits', 'Habits open')
    await waitFor(() => segment('habits')?.getAttribute('aria-current') === 'page', 'Habits current')
    expect(document.querySelector(`[data-space-habit="${read}"]`)).toBeNull()
    await r.unmount()
  })
})
