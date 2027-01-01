// @vitest-environment happy-dom
// A habit in a project's list (fork: project-habit-rows): drawn once, as Today's habit row,
// keeping its place among the project's tasks; its occurrence records are not listed.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { checkInInstance } from '../lib/habitInstanceActions'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setMeta } from '../lib/db'
import { refreshViewerZone, setDateTime } from '../lib/dates'
import { platform } from '../lib/platform'
import { checkIn } from '../lib/habitActions'
import { habitExtraReminderId, habitReminderId } from '../lib/habitReminders'
import { instanceId } from '../lib/habitInstances'
import { amountsOf } from '../lib/habits'
import { occurrenceId } from '../lib/ids'
import { createProject, createTask, resetDeviceId, updateTask } from '../lib/ops'
import { createLabel } from '../lib/labels'
import { setHabitsOn } from '../lib/habitPrefs'
import { createView, updateView } from '../lib/views'
import { FilterView } from './FilterView'
import { SavedViewRoute } from './SavedViewView'
import { createSection, saveViewMode } from '../lib/sections'
import type { Task, User } from '../lib/types'
import { click, key, render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { navigate } from './router'
import { Shell } from './Shell'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', createdAt: 0 } as User
const TODAY = '2026-12-09'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 9, 7, 0))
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
  vi.restoreAllMocks()
  refreshViewerZone()
  resetPanel()
})

const task = async (id: string) => (await db.tasks.get(id)) as Task
const habitRows = () => [...document.querySelectorAll<HTMLElement>('[data-day-entry="habit"]')]
const taskRow = (id: string) => document.querySelector<HTMLElement>(`li[data-drag-id="task-row"][data-task-id="${id}"]`)
const anyRow = (id: string) => document.querySelector<HTMLElement>(`[data-task-id="${id}"]`)

/** A project with a plain task, then a daily habit due today, in that order. */
async function projectWithHabit(extra: Partial<Task> = {}) {
  const project = await createProject({ name: 'Health' })
  const plain = await createTask({ title: 'Book a check-up', project_id: project })
  const habit = await createTask({ title: 'Stretch', project_id: project, due: { date: TODAY }, recurrence: 'every day' })
  await updateTask(habit, { habit: true, ...extra })
  return { project, plain, habit }
}

async function open(project: string) {
  navigate({ view: 'project', id: project })
  return render(<Shell user={user} onLogout={() => {}} />)
}

describe('a habit in its project list', () => {
  it('puts a timed habit in the same wide date track as project tasks', async () => {
    const { project } = await projectWithHabit({ due: { date: TODAY, time: '12:00' }, estimate_minutes: 15 })
    const r = await open(project)
    await waitFor(() => habitRows().length === 1, 'habit')
    const [row] = habitRows()
    expect(row.querySelector('[data-row-time]')?.textContent).toBe('12:00')
    expect(row.querySelector('[data-row-cell="date"] [data-when-time]')?.textContent).toBe('12:00')
    expect(row.querySelector('[data-row-cell="estimate"]')?.textContent).toContain('15m')
    await r.unmount()
  })

  it('refreshes the kept mark when the viewer zone changes without a date change', async () => {
    vi.setSystemTime(new Date(2026, 9, 14, 12))
    const zone = vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
    refreshViewerZone()
    const { project, habit } = await projectWithHabit({ due: { date: '2026-10-15', time: '01:00', tz: 'UTC' } })
    await checkIn(habit)
    const r = await open(project)
    await waitFor(() => !!habitRows()[0]?.dataset.kept, 'kept in New York')
    zone.mockReturnValue('UTC')
    await act(async () => { refreshViewerZone() })
    expect(habitRows()[0].dataset.kept).toBeUndefined()
    await r.unmount()
  })

  it('shows once, as the habit row, with its moved entry and done record not listed', async () => {
    const { project, plain, habit } = await projectWithHabit()
    const series = await task(habit)
    // Yesterday's entry, still open, moved to tomorrow; and a done record for the day before.
    const moved = occurrenceId(habit, '2026-12-08')
    await db.tasks.put({ ...series, id: moved, habit: false, recurrence: null, series_id: habit, occurrence_date: '2026-12-08', due: { date: '2026-12-10' } } as never)
    const done = occurrenceId(habit, '2026-12-07')
    await db.tasks.put({ ...series, id: done, habit: false, recurrence: null, series_id: habit, occurrence_date: '2026-12-07', due: { date: '2026-12-07' }, completed_at: Date.now() - 86_400_000 } as never)
    // Completed tasks shown (every list ends with them) and kept in place, so a done record would be a row of the list.
    await setMeta(`list-completed-in-place:${project}`, true)
    const r = await open(project)
    await waitFor(() => !!taskRow(plain) && habitRows().length === 1, 'the rows')
    const [row] = habitRows()
    expect(row.dataset.taskId).toBe(habit)
    expect(row.querySelector('[data-entry-check]')).toBeTruthy()
    expect(row.querySelector('[data-entry-open]')!.textContent).toContain('Stretch')
    // Not a plain task row, and the records are not rows at all.
    expect(taskRow(habit)).toBeNull()
    expect(anyRow(moved)).toBeNull()
    expect(anyRow(done)).toBeNull()
    expect(document.querySelectorAll(`[data-task-id="${habit}"]`).length).toBe(1)
    await r.unmount()
  })

  it('checking it in keeps today', async () => {
    const { project, habit } = await projectWithHabit()
    const r = await open(project)
    await waitFor(() => habitRows().length === 1, 'the habit row')
    await click(habitRows()[0].querySelector<HTMLElement>('[data-entry-check]')!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(habit, TODAY)))?.completed_at, 'today recorded')
    expect((await task(habit)).due?.date).toBe('2026-12-10')
    await waitFor(() => habitRows()[0]?.dataset.kept !== undefined, 'the row shows it kept')
    await r.unmount()
  })

  it('an amount habit with several reminder times adds a step per check-in, as one row', async () => {
    const { project, habit } = await projectWithHabit({ due: { date: TODAY, time: '10:50' }, habit_amount: 3, habit_step: 1 } as Partial<Task>)
    const base = { task_id: habit, kind: 'relative', fire_at: null, delivered_at: null, dismissed_at: null, created_at: 1, deleted_at: null }
    await db.reminders.put({ ...base, id: habitReminderId(habit), offset_minutes: 0 } as never)
    for (const [i, off] of [190, 430].entries()) await db.reminders.put({ ...base, id: habitExtraReminderId(habit, i + 1), offset_minutes: off } as never)
    const r = await open(project)
    await waitFor(() => habitRows().length === 1, 'one habit row, not one per time')
    const amount = async () => amountsOf(new Set([habit]), await db.habitTallies.toArray()).get(TODAY) ?? 0
    await click(habitRows()[0].querySelector<HTMLElement>('[data-entry-check]')!)
    await waitFor(async () => (await amount()) === 1, 'the first time')
    await click(habitRows()[0].querySelector<HTMLElement>('[data-entry-check]')!)
    await waitFor(async () => (await amount()) === 2, 'the next time')
    await r.unmount()
  })

  it('a habit with habit_times checks in its next instance, keeping the day only with the last (habit-times D3)', async () => {
    const { project, habit } = await projectWithHabit({ due: { date: TODAY, time: '09:00' }, habit_times: ['09:00', '13:00'] } as Partial<Task>)
    const r = await open(project)
    await waitFor(() => habitRows().length === 1, 'one habit row, not one per instance')
    const outcome = async (time: string) => (await db.habitInstances.get(instanceId(habit, TODAY, time)))?.outcome
    await click(habitRows()[0].querySelector<HTMLElement>('[data-entry-check]')!)
    await waitFor(async () => (await outcome('09:00')) === 'done', 'the first instance')
    expect(await outcome('13:00')).toBeUndefined()
    expect(await db.tasks.get(occurrenceId(habit, TODAY))).toBeUndefined()
    await click(habitRows()[0].querySelector<HTMLElement>('[data-entry-check]')!)
    await waitFor(async () => (await outcome('13:00')) === 'done', 'the next instance')
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(habit, TODAY)))?.completed_at, 'the day kept')
    await r.unmount()
  })

  it('drags within its section like a task row', async () => {
    const { project, plain, habit } = await projectWithHabit()
    const later = await createTask({ title: 'Buy running shoes', project_id: project })
    const r = await open(project)
    await waitFor(() => habitRows().length === 1 && !!taskRow(later), 'the rows')
    expect((await task(habit)).position).toBeLessThan((await task(later)).position)
    // As dropDepth.test.tsx: press on the habit row, move into the bottom quarter of the last row, release.
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top: 100, height: 40, bottom: 140, left: 0, right: 600, width: 600, x: 0, y: 100, toJSON: () => ({}) }))
    const over = taskRow(later)!
    document.elementFromPoint = () => over
    await act(async () => {
      habitRows()[0].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, clientX: 100, clientY: 20 }))
      window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 100, clientY: 136 }))
    })
    await waitFor(() => !!document.querySelector('[data-drop-indicator]'), 'the drop line')
    await act(async () => {
      window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', clientX: 100, clientY: 136 }))
    })
    await waitFor(async () => (await task(habit)).position > (await task(later)).position, 'the habit moved after the last task')
    expect((await task(plain)).position).toBeLessThan((await task(later)).position)
    // Every row measured at one place hides the list's rows (list-rendering-at-scale): measure them as they are again.
    rect.mockRestore()
    await waitFor(() => habitRows().length === 1, 'the habit row')
    await r.unmount()
  })

  it('leaves a task that is not a habit a plain task row', async () => {
    const { project, plain } = await projectWithHabit()
    const r = await open(project)
    await waitFor(() => !!taskRow(plain) && habitRows().length === 1, 'the rows')
    const row = taskRow(plain)!
    expect(row.dataset.dayEntry).toBeUndefined()
    expect(row.querySelector('[data-check-mark]')).toBeTruthy()
    expect(row.querySelector('[data-entry-check]')).toBeNull()
    expect(row.textContent).toContain('Book a check-up')
    await r.unmount()
  })
})

describe('a habit row in its project list, as its other rows (Copilot review on #48)', () => {
  const check = () => habitRows()[0].querySelector<HTMLButtonElement>('[data-entry-check]')!

  it('is a task row while the list selects: a Ctrl-click ticks, Select All ticks the habit as a task row (4892162042)', async () => {
    const { project, plain, habit } = await projectWithHabit()
    const r = await open(project)
    await waitFor(() => !!taskRow(plain) && habitRows().length === 1, 'the rows')
    await act(async () => { taskRow(plain)!.querySelector('[data-row-open]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })) })
    await waitFor(() => !!taskRow(plain)?.hasAttribute('data-ticked'), 'the plain task ticked')
    await waitFor(() => !!taskRow(habit) && habitRows().length === 0, 'the habit drawn as a task row while selecting')
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'a', ctrlKey: true })) })
    await waitFor(() => !!taskRow(habit)?.hasAttribute('data-ticked'), 'the habit ticked')
    await r.unmount()
  })

  it('a Ctrl-click on the habit row itself ticks it into a selection (project-habit-rows follow-ups)', async () => {
    const { project, habit } = await projectWithHabit()
    const r = await open(project)
    await waitFor(() => habitRows().length === 1, 'the habit row')
    await act(async () => { habitRows()[0].querySelector('[data-entry-open]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })) })
    await waitFor(() => !!taskRow(habit)?.hasAttribute('data-ticked'), 'the habit ticked, drawn as a task row')
    await r.unmount()
  })

  it('a right-click opens the habit menu: Check in, Skip, Note…, and the task actions one step away (project-habit-rows follow-ups)', async () => {
    const { project } = await projectWithHabit()
    const r = await open(project)
    await waitFor(() => habitRows().length === 1, 'the habit row')
    await act(async () => { habitRows()[0].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })) })
    const action = (id: string) => document.querySelector(`[data-occurrence-action="${id}"]`)
    await waitFor(() => !!action('note'), 'the habit menu')
    expect(!!action('done') && !!action('skip') && !!action('open') && !!action('task-menu')).toBe(true)
    await click(action('task-menu')!)
    await waitFor(() => !action('note') && document.querySelectorAll('[role="menuitem"]').length > 0, 'the task menu')
    await r.unmount()
  })

  it('the menu\'s Note… opens the day\'s note in the project list (review of #66)', async () => {
    const { project } = await projectWithHabit()
    const r = await open(project)
    await waitFor(() => habitRows().length === 1, 'the habit row')
    await act(async () => { habitRows()[0].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })) })
    await waitFor(() => !!document.querySelector('[data-occurrence-action="note"]'), 'the habit menu')
    await click(document.querySelector<HTMLElement>('[data-occurrence-action="note"]')!)
    await waitFor(() => !!document.querySelector('[data-testid="day-note"]'), 'the note dialog')
    expect(document.querySelectorAll('[data-testid="day-note"]').length).toBe(1)
    await r.unmount()
  })

  it('a touch hold and release on the draggable habit row opens the habit menu, not the task menu (review of #66)', async () => {
    const { project } = await projectWithHabit()
    const r = await open(project)
    await waitFor(() => habitRows().length === 1, 'the habit row')
    const li = habitRows()[0]
    const touch = (target: EventTarget, type: string) => act(() => {
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 3, pointerType: 'touch', clientX: 40, clientY: 20, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true }))
    })
    touch(li, 'pointerdown')
    await waitFor(() => li.hasAttribute('data-touch-hold'), 'the row to arm')
    touch(window, 'pointerup')
    await waitFor(() => !!document.querySelector('[data-occurrence-action="note"]'), 'the habit menu')
    await r.unmount()
  })

  it('on a phone too, the habit row\'s hold keeps its own menu: it does not start selection (hold-to-select)', async () => {
    const real = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: /pointer:\s*coarse/.test(q) ? true : /pointer:\s*fine/.test(q) ? false : real.call(window, q).matches, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      const { project } = await projectWithHabit()
      const r = await open(project)
      await waitFor(() => habitRows().length === 1, 'the habit row')
      const li = habitRows()[0]
      const touch = (target: EventTarget, type: string) => act(() => {
        target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 3, pointerType: 'touch', clientX: 40, clientY: 20, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true }))
      })
      touch(li, 'pointerdown')
      await waitFor(() => li.hasAttribute('data-touch-hold'), 'the row to arm')
      touch(window, 'pointerup')
      await waitFor(() => !!document.querySelector('[data-occurrence-action="note"]'), 'the habit menu')
      expect(li.hasAttribute('data-ticked')).toBe(false)
      await r.unmount()
    } finally { window.matchMedia = real }
  })

  it('cannot be checked in by a viewer of a shared project (4892162093)', async () => {
    const { project, habit } = await projectWithHabit()
    await db.memberships.put({ projectId: project, role: 'viewer', ownerId: 'someone', members: [] } as never)
    const r = await open(project)
    await waitFor(() => habitRows().length === 1, 'the habit row')
    expect(check().disabled).toBe(true)
    await click(check())
    expect(await db.tasks.get(occurrenceId(habit, TODAY))).toBeUndefined()
    await r.unmount()
  })

  it('is a task row, with its fold, while the habit has subtasks (4892162142)', async () => {
    const { project, habit } = await projectWithHabit()
    await createTask({ title: 'Warm up', project_id: project, parent_id: habit })
    const r = await open(project)
    await waitFor(() => !!taskRow(habit), 'the habit as a task row')
    expect(habitRows()).toHaveLength(0)
    expect(document.body.textContent).toContain('Warm up')
    await r.unmount()
  })

  it('a habit due later shows the later mark and checks in early, as the Habits board (4892162203)', async () => {
    const { project } = await projectWithHabit({ due: { date: '2026-12-11' } } as Partial<Task>)
    const r = await open(project)
    await waitFor(() => habitRows().length === 1, 'the habit row')
    expect(check().querySelector('[data-ring]')?.getAttribute('data-ring')).toBe('later')
    expect(check().getAttribute('aria-label')).toMatch(/^Check in Stretch early \(/)
    await r.unmount()
  })

  it('leaves the board as it was: its records stay cards (4892162266)', async () => {
    const { project, habit } = await projectWithHabit()
    const series = await task(habit)
    const moved = occurrenceId(habit, '2026-12-08')
    await db.tasks.put({ ...series, id: moved, habit: false, recurrence: null, series_id: habit, occurrence_date: '2026-12-08', due: { date: '2026-12-10' } } as never)
    await saveViewMode(project, 'board')
    const r = await open(project)
    await waitFor(() => !!anyRow(moved), 'the moved entry is a card')
    expect(habitRows()).toHaveLength(0)
    await r.unmount()
  })

  it("an empty section does not count or reveal the habit's done records (4892162293)", async () => {
    const { project, habit } = await projectWithHabit()
    const old = await createSection(project, 'Old place')
    const series = await task(habit)
    const done = occurrenceId(habit, '2026-12-07')
    await db.tasks.put({ ...series, id: done, habit: false, recurrence: null, series_id: habit, occurrence_date: '2026-12-07', due: { date: '2026-12-07' }, section_id: old, completed_at: Date.now() - 86_400_000 } as never)
    const r = await open(project)
    await waitFor(() => habitRows().length === 1 && document.body.textContent!.includes('Old place'), 'the rows and the section')
    const header = [...document.querySelectorAll<HTMLElement>('[data-group-note]')].map((n) => n.textContent ?? '')
    expect(header.some((x) => x.includes('completed'))).toBe(false)
    expect(document.querySelector('[data-reveal-completed]')).toBeNull()
    await r.unmount()
  })

  it('a habit with habit_times fills by its share and reads "1 of 3" (habit-times D6)', async () => {
    const { project, habit } = await projectWithHabit({ due: { date: TODAY, time: '09:00' }, habit_times: ['09:00', '13:00', '18:00'] } as Partial<Task>)
    await checkInInstance(habit, null, false, { today: TODAY })
    const r = await open(project)
    await waitFor(() => habitRows().length === 1, 'the habit row')
    await waitFor(() => check().querySelector('[data-ring]')?.getAttribute('data-ring') === 'partial', 'the share')
    expect(check().getAttribute('aria-label')).toContain('1 of 3')
    await r.unmount()
  })
})

describe('a habit on a label\'s page (#48 follow-ups)', () => {
  it('shows once, as the habit row, with its moved entry not listed, and checks in', async () => {
    const label = await createLabel({ name: 'health' })
    const plain = await createTask({ title: 'Book a check-up', labels: [label] })
    const habit = await createTask({ title: 'Stretch', labels: [label], due: { date: TODAY }, recurrence: 'every day' })
    await updateTask(habit, { habit: true })
    const series = await task(habit)
    const moved = occurrenceId(habit, '2026-12-08')
    await db.tasks.put({ ...series, id: moved, habit: false, recurrence: null, series_id: habit, occurrence_date: '2026-12-08', due: { date: '2026-12-10' } } as never)
    navigate({ view: 'label', id: label })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!taskRow(plain) && habitRows().length === 1, 'the rows')
    expect(taskRow(habit)).toBeNull()
    expect(anyRow(moved)).toBeNull()
    await click(habitRows()[0].querySelector<HTMLElement>('[data-entry-check]')!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(habit, TODAY)))?.completed_at, 'today kept')
    await r.unmount()
  })

  it('an entry labelled on its own, its habit not, stays listed (review of #67)', async () => {
    const label = await createLabel({ name: 'errands' })
    const habit = await createTask({ title: 'Stretch', due: { date: TODAY }, recurrence: 'every day' })
    await updateTask(habit, { habit: true })
    const series = await task(habit)
    const moved = occurrenceId(habit, '2026-12-08')
    await db.tasks.put({ ...series, id: moved, habit: false, recurrence: null, series_id: habit, occurrence_date: '2026-12-08', due: { date: '2026-12-10' }, labels: [label] } as never)
    navigate({ view: 'label', id: label })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!anyRow(moved), 'the labelled entry')
    expect(habitRows()).toHaveLength(0)
    await r.unmount()
  })
})

describe('a habit in filter results', () => {
  async function matches() {
    const { project, habit } = await projectWithHabit({ priority: 1 })
    const moved = occurrenceId(habit, '2026-12-08')
    await db.tasks.put({ ...await task(habit), id: moved, habit: false, recurrence: null, series_id: habit, occurrence_date: '2026-12-08', due: { date: '2026-12-10' } } as never)
    return { project, habit, moved }
  }

  it('omits the project under its heading and respects the Estimate toggle in New view', async () => {
    const { habit } = await projectWithHabit({ priority: 1, estimate_minutes: 15 })
    const r = await render(<FilterView initialQuery="p1" />)
    try {
      const estimate = () => anyRow(habit)?.querySelector('[data-estimate], [data-fact="estimate"]')
      await waitFor(() => !!estimate() && habitRows().length === 1)
      expect(anyRow(habit)?.querySelector('[data-row-cell="project"], [data-fact="project"]')).toBeNull()
      await click(r.container.querySelector('[data-display-trigger]')!)
      await waitFor(() => !!document.querySelector('[data-prop="estimate"]'))
      await click(document.querySelector('[data-prop="estimate"]')!)
      await waitFor(() => !estimate() && habitRows().length === 1)
    } finally { await r.unmount() }
  })

  it('checks in today from New view without listing the moved entry', async () => {
    const { habit, moved } = await matches()
    const r = await render(<FilterView initialQuery="p1" />)
    await waitFor(() => !!anyRow(habit))
    expect(anyRow(moved)).toBeNull()
    await waitFor(() => habitRows().length === 1)
    await click(habitRows()[0].querySelector('[data-entry-check]')!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(habit, TODAY)))?.completed_at)
    await r.unmount()
  })

  it('keeps a moved entry when only its date matches', async () => {
    const { habit, moved } = await matches()
    const r = await render(<FilterView initialQuery="due = tomorrow" />)
    await waitFor(() => !!anyRow(moved))
    expect(anyRow(habit)).toBeNull()
    await r.unmount()
  })

  it('selects only visible tasks in a saved list, including a Ctrl-clicked habit', async () => {
    const { habit, moved } = await matches()
    await createTask({ title: 'First', priority: 1 })
    const id = await createView({ name: 'Urgent', query: 'p1', group_by: 'none' })
    const r = await render(<SavedViewRoute id={id} />)
    await waitFor(() => !!anyRow(habit))
    expect(anyRow(moved)).toBeNull()
    await waitFor(() => habitRows().length === 1)
    await act(async () => { habitRows()[0].querySelector('[data-entry-open]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })) })
    await waitFor(() => !!anyRow(habit)?.hasAttribute('data-ticked'))
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'a', ctrlKey: true })) })
    await waitFor(() => document.querySelector('[data-selection-bar] [role="status"]')?.textContent === '2 selected')
    expect(await db.tasks.get(occurrenceId(habit, TODAY))).toBeUndefined()
    await r.unmount()
  })

  it('moves the habit in the saved order without the hidden entry', async () => {
    const { habit } = await matches()
    const other = await createTask({ title: 'Next', priority: 1, due: { date: '2026-12-11' } })
    const id = await createView({ name: 'Urgent', query: 'p1', group_by: 'none', sort_by: 'due' })
    const r = await render(<SavedViewRoute id={id} />)
    await waitFor(() => habitRows().length === 1)
    await key(document.body, 'j')
    expect(habitRows()[0].getAttribute('aria-current')).toBe('true')
    await key(document.body, 'ArrowDown', { altKey: true })
    await waitFor(async () => (await db.views.get(id))?.sort_by === 'position')
    expect((await db.views.get(id))?.manual_order).toEqual([other, habit])
    await r.unmount()
  })

  it('keeps one dialog host when the same habit appears in two label groups', async () => {
    const { habit } = await matches()
    const labels = [await createLabel({ name: 'Health' }), await createLabel({ name: 'Morning' })]
    await updateTask(habit, { labels })
    const id = await createView({ name: 'Urgent', query: 'p1', group_by: 'label' })
    const r = await render(<SavedViewRoute id={id} />)
    await waitFor(() => habitRows().length === 2)
    await act(async () => { habitRows()[1].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })) })
    await waitFor(() => !!document.querySelector('[data-occurrence-action="note"]'))
    await click(document.querySelector('[data-occurrence-action="note"]')!)
    await waitFor(() => !!document.querySelector('[data-testid="day-note"]'))
    expect(document.querySelectorAll('[data-testid="day-note"]')).toHaveLength(1)
    await r.unmount()
  })

  it('keeps the habit menu but disables viewer check-ins', async () => {
    const { project } = await matches()
    await db.memberships.put({ projectId: project, role: 'viewer', ownerId: 'someone', members: [] } as never)
    const id = await createView({ name: 'Urgent', query: 'p1' })
    const r = await render(<SavedViewRoute id={id} />)
    await waitFor(() => habitRows().length === 1)
    expect(habitRows()[0].querySelector<HTMLButtonElement>('[data-entry-check]')!.disabled).toBe(true)
    await act(async () => { habitRows()[0].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })) })
    await waitFor(() => !!document.querySelector('[data-occurrence-action="open"]'))
    expect(document.querySelector('[data-occurrence-action="done"]')).toBeNull()
    await r.unmount()
  })

  it('keeps a matching parent habit foldable in a nested saved list', async () => {
    const { project, habit, moved } = await matches()
    const child = await createTask({ title: 'Warm up', project_id: project, parent_id: habit, priority: 1 })
    const id = await createView({ name: 'Urgent', query: 'p1' })
    await updateView(id, { subtasks: 'nested' })
    const r = await render(<SavedViewRoute id={id} />)
    await waitFor(() => !!anyRow(child))
    await click(anyRow(habit)!.querySelector('button[aria-expanded]')!)
    await waitFor(() => !anyRow(child))
    expect(anyRow(moved)).toBeNull()
    await r.unmount()
  })

  it.each(['board', 'off'])('keeps both tasks with %s', async (mode) => {
    const { habit, moved } = await matches()
    if (mode === 'off') await setHabitsOn(false)
    const id = await createView({ name: 'Urgent', query: 'p1', layout: mode === 'board' ? 'board' : 'list' })
    const r = await render(<SavedViewRoute id={id} />)
    await waitFor(() => !!anyRow(habit) && !!anyRow(moved))
    expect(habitRows()).toHaveLength(0)
    await r.unmount()
  })
})
