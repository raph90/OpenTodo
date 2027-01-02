// @vitest-environment happy-dom
// What a goal's links put on its plan (fork change goal-plan-linked-items, task 4.5): a
// sub-project's task on its due and start dates, a weekly habit's circles and placing one on
// a day, a week's sector task moved to a day, a fixed-day habit ticked from the plan, the
// Undated source, the linked items folding above the plan, and the Plan tab's linked rows.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setDateTime } from '../../lib/dates'
import { db } from '../../lib/db'
import { createGoal, setGoalLink } from '../../lib/goalActions'
import { setGoalsOn } from '../../lib/goalPrefs'
import { occurrenceId } from '../../lib/ids'
import { setPastDay } from '../../lib/habitActions'
import { createProject, createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { act } from 'react'
import { click, render, waitFor } from '../../ui/test-utils'
import { GoalPage } from './GoalPage'
import GoalsScreen from './GoalsScreen'

// Wednesday 14 January 2026; weeks start on Monday 12 January.
const today = '2026-01-14'
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 0, 14, 12, 0))
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  await setGoalsOn(true)
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const q = (s: string) => document.querySelector<HTMLElement>(s)
const qa = (s: string) => [...document.querySelectorAll<HTMLElement>(s)]
const goal = () => createGoal({ title: 'Wedding ready', start_date: '2026-01-12', target_date: '2026-02-08' })

async function habit(title: string, over: Record<string, unknown> = {}) {
  const id = await createTask({ title, recurrence: 'every day', due: { date: '2026-01-05' } })
  await updateTask(id, { habit: true, ...over })
  return id
}

it('shows a sub-project\'s task on its due and start dates, with no Remove from plan', async () => {
  const g = await goal()
  const wedding = await createProject({ name: 'Wedding' })
  const venue = await createProject({ name: 'Venue', parent_id: wedding })
  const band = await createTask({ title: 'Book the band', project_id: venue, due: { date: '2026-01-16' } })
  await updateTask(band, { start: '2026-01-13' })
  await setGoalLink(g, 'project', wedding)
  const page = await render(<GoalPage id={g} />)
  await waitFor(() => !!q(`[data-plan-day="2026-01-16"] [data-plan-item="${band}"]`), 'due row')
  expect(q(`[data-plan-day="2026-01-13"] [data-plan-start="${band}"]`)?.textContent).toContain('Book the band starts')
  expect(q('[data-plan-day="2026-01-13"] [data-plan-start] [data-plan-check]')).toBeNull()
  await click(q(`[data-plan-item="${band}"] [aria-label="Menu for Book the band"]`)!)
  await waitFor(() => !!q('[role="menu"]'), 'menu')
  expect(q('[role="menu"]')!.textContent).toContain('Move to…')
  expect(q('[role="menu"]')!.textContent).not.toContain('Remove from plan')
  await page.unmount()
})

it('folds the linked items above the plan, and remembers the fold', async () => {
  const g = await goal()
  const page = await render(<GoalPage id={g} />)
  await waitFor(() => !!q('[data-goal-plan]') && !!q('[data-goal-breakdown]'), 'page')
  expect(q('[data-goal-breakdown]')!.compareDocumentPosition(q('[data-goal-plan]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(q('[data-goal-link-open]')).not.toBeNull()
  await click(q('[data-goal-breakdown-fold]')!)
  await waitFor(() => q('[data-goal-breakdown]')?.dataset.goalBreakdown === 'folded', 'folded')
  expect(q('[data-goal-link-open]')).toBeNull()
  await page.unmount()
  const again = await render(<GoalPage id={g} />)
  await waitFor(() => !!q('[data-goal-breakdown]'), 'page again')
  expect(q('[data-goal-breakdown]')!.dataset.goalBreakdown).toBe('folded')
  await again.unmount()
})

it('draws a weekly habit\'s circles and plans a day from an empty one', async () => {
  const g = await goal()
  const swim = await habit('Swim', { habit_target: 3, habit_period: 'week' })
  await setPastDay(swim, '2026-01-12', 'done')
  await setGoalLink(g, 'habit', swim)
  const page = await render(<GoalPage id={g} />)
  const circles = () => qa('[data-plan-week="2026-01-12"] [data-plan-circle]')
  await waitFor(() => circles().length === 3, 'three circles')
  expect(circles().map((c) => c.dataset.planCircle)).toEqual(['kept', 'empty', 'empty'])
  expect(circles()[0].textContent).toBe('M')
  await click(circles()[1])
  await waitFor(() => qa('[role="option"]').some((o) => o.textContent?.includes('Fri')), 'days offered')
  await click(qa('[role="option"]').find((o) => o.textContent?.includes('Fri'))!)
  const friday = occurrenceId(swim, '2026-01-16')
  await waitFor(() => !!q(`[data-plan-day="2026-01-16"] [data-plan-item="${friday}"]`), 'Swim on Friday')
  expect((await db.tasks.get(friday))!.plan_goal_id).toBe(g)
  await waitFor(() => circles()[1]?.dataset.planCircleDay === '2026-01-16', 'placed circle')
  expect(circles()[1].textContent).toBe('F')
  await page.unmount()
})

it('moves a week\'s sector task onto a day, its do date taking the sector\'s place', async () => {
  const g = await goal()
  const label = 'l-speech'
  await db.labels.put({ id: label, name: 'Speech', color: null, deleted_at: null } as never)
  const speech = await createTask({ title: 'Write the speech' })
  await updateTask(speech, { labels: [label], sector: '2026-W03' })
  await setGoalLink(g, 'label', label)
  const page = await render(<GoalPage id={g} />)
  await waitFor(() => !!q(`[data-plan-week="2026-01-12"] [data-plan-sector-item="${speech}"]`), 'sector row')
  expect(q('[data-plan-week="2026-01-12"] [data-plan-sector]')!.textContent).toContain('From this time sector')
  await click(q(`[data-plan-sector-item="${speech}"] [aria-label="Menu for Write the speech"]`)!)
  await waitFor(() => !!q('[role="menu"]'), 'menu')
  await click(qa('[role="menuitem"]').find((m) => m.textContent?.includes('Move to…'))!)
  await waitFor(() => qa('[role="option"]').some((o) => o.textContent?.includes('Sat')), 'days')
  await click(qa('[role="option"]').find((o) => o.textContent?.includes('Sat'))!)
  await waitFor(() => !!q(`[data-plan-day="2026-01-17"] [data-plan-item="${speech}"]`), 'on Saturday')
  // One "when" at a time (time-sectors D2): the do date replaces the sector.
  expect(await db.tasks.get(speech)).toMatchObject({ due: { date: '2026-01-17' }, sector: '' })
  expect((await db.tasks.get(speech))!.plan_goal_id ?? null).toBeNull()
  await page.unmount()
})

it('ticks a fixed-day habit\'s day from the plan, writing its record', async () => {
  const g = await goal()
  const gym = await habit('Gym')
  await setGoalLink(g, 'habit', gym)
  const page = await render(<GoalPage id={g} />)
  const record = occurrenceId(gym, today)
  const row = `[data-plan-day="${today}"] [data-plan-item="${record}"]`
  await waitFor(() => !!q(row), 'Gym today')
  // Its history starts the day it was made: the day before has nothing, the day after waits.
  expect(q('[data-plan-day="2026-01-13"] [data-plan-item]')).toBeNull()
  expect(q(`[data-plan-day="2026-01-15"] [data-plan-item="${occurrenceId(gym, '2026-01-15')}"]`)?.dataset.planStatus).toBe('pending')
  await click(q(`${row} [data-plan-check]`)!)
  await waitFor(async () => !!(await db.tasks.get(record))?.completed_at, 'record written')
  await waitFor(() => q(row)?.dataset.planStatus === 'kept', 'kept')
  await page.unmount()
})

it('lists the linked tasks with no dates under Undated', async () => {
  const g = await goal()
  const wedding = await createProject({ name: 'Wedding' })
  const venue = await createProject({ name: 'Venue', parent_id: wedding })
  await createTask({ title: 'Call the florist', project_id: venue })
  await createTask({ title: 'Book the band', project_id: venue, due: { date: '2026-01-16' } })
  await setGoalLink(g, 'project', wedding)
  const { GoalPlanPanel } = await import('./GoalPlanPanel')
  const page = await render(<GoalPlanPanel goalId={g} />)
  await waitFor(() => !!q('[data-plan-source]'), 'panel')
  await click(q('[data-plan-source]')!)
  await waitFor(() => qa('[role="option"]').some((o) => o.textContent === 'Undated'), 'Undated offered')
  await click(qa('[role="option"]').find((o) => o.textContent === 'Undated')!)
  await waitFor(() => q('[data-plan-source]')?.dataset.planSource === 'undated', 'chosen')
  const rows = () => qa('[data-plan-source-row]').map((r) => r.textContent)
  await waitFor(() => rows().some((r) => r?.includes('Call the florist')), 'florist')
  expect(rows().some((r) => r?.includes('Book the band'))).toBe(false)
  await page.unmount()
})

it('shows a goal\'s linked task on the Plan tab', async () => {
  const g = await goal()
  const wedding = await createProject({ name: 'Wedding' })
  const band = await createTask({ title: 'Book the band', project_id: wedding, due: { date: '2026-01-15' } })
  await setGoalLink(g, 'project', wedding)
  const page = await render(<GoalsScreen tab="plan" />)
  await waitFor(() => !!q(`[data-plan-tab] [data-plan-item="${band}"]`), 'linked row')
  expect(q('[data-plan-goal]')!.textContent).toContain('Wedding ready')
  // By day, a linked row names its goal too (plan-tab-folds).
  await click([...q('[data-plan-grouping]')!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'By day')!)
  await waitFor(() => q(`[data-plan-item="${band}"] [data-plan-note]`)?.textContent === 'Wedding ready', 'the goal named')
  await page.unmount()
})

// PR 227 review: a start row's goal names stay on one line, as a due row's do.
it('keeps a linked start row\'s goal names on one line', async () => {
  const g = await goal()
  const wedding = await createProject({ name: 'Wedding' })
  const band = await createTask({ title: 'Book the band', project_id: wedding, due: { date: '2026-01-20' } })
  await updateTask(band, { start: '2026-01-15' })
  await setGoalLink(g, 'project', wedding)
  const page = await render(<GoalsScreen tab="plan" />)
  await waitFor(() => !!q('[data-plan-grouping]'), 'switch')
  await click([...q('[data-plan-grouping]')!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'By day')!)
  await waitFor(() => q(`[data-plan-start="${band}"] [data-plan-note]`)?.textContent === 'Wedding ready', 'the goal named')
  expect(q(`[data-plan-start="${band}"] [data-plan-note]`)!.className).toContain('truncate')
  await page.unmount()
})

// PR 202 review.
it('shows a monthly habit\'s circles above the weeks of the Plan tab\'s month', async () => {
  const g = await goal()
  const read = await habit('Read a chapter', { habit_target: 4, habit_period: 'month' })
  await setGoalLink(g, 'habit', read)
  const page = await render(<GoalsScreen tab="plan" />)
  await waitFor(() => !!q('[data-plan-length]'), 'switch')
  await click([...q('[data-plan-length]')!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Month')!)
  await waitFor(() => qa('[data-plan-month-extras] [data-plan-circle]').length === 4, 'month circles')
  await page.unmount()
})

// PR 227 review.
it('folds a goal\'s monthly circles with the goal in the Plan tab\'s Month', async () => {
  const g = await goal()
  const read = await habit('Read a chapter', { habit_target: 4, habit_period: 'month' })
  await setGoalLink(g, 'habit', read)
  const wedding = await createProject({ name: 'Wedding' })
  await createTask({ title: 'Book the band', project_id: wedding, due: { date: '2026-01-15' } })
  await setGoalLink(g, 'project', wedding)
  const page = await render(<GoalsScreen tab="plan" />)
  await waitFor(() => !!q('[data-plan-length]'), 'switch')
  await click([...q('[data-plan-length]')!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Month')!)
  await waitFor(() => qa('[data-plan-month-extras] [data-plan-circle]').length === 4 && !!q(`[data-plan-goal-fold="${g}"]`), 'month circles')
  await click(q(`[data-plan-goal-fold="${g}"]`)!)
  await waitFor(() => qa('[data-plan-month-extras] [data-plan-circle]').length === 0, 'folded with the goal')
  await click(q(`[data-plan-goal-fold="${g}"]`)!)
  await waitFor(() => qa('[data-plan-month-extras] [data-plan-circle]').length === 4, 'open again')
  await page.unmount()
})

// PR 227 review: a goal folded where it has dated items, in a month it has only monthly circles.
it('shows a folded goal\'s monthly circles in a month where no week gives it a heading', async () => {
  const g = await createGoal({ title: 'Wedding ready', start_date: '2026-01-12', target_date: '2026-03-31' })
  const read = await habit('Read a chapter', { habit_target: 4, habit_period: 'month' })
  await setGoalLink(g, 'habit', read)
  const wedding = await createProject({ name: 'Wedding' })
  await createTask({ title: 'Book the band', project_id: wedding, due: { date: '2026-01-15' } })
  await setGoalLink(g, 'project', wedding)
  const page = await render(<GoalsScreen tab="plan" />)
  await waitFor(() => !!q('[data-plan-length]'), 'switch')
  await click([...q('[data-plan-length]')!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Month')!)
  await waitFor(() => !!q(`[data-plan-goal-fold="${g}"]`), 'the goal heading')
  await click(q(`[data-plan-goal-fold="${g}"]`)!)
  await waitFor(() => qa('[data-plan-month-extras] [data-plan-circle]').length === 0, 'folded')
  await click(q('[data-plan-next]')!)
  await waitFor(() => qa('[data-plan-month-extras] [data-plan-circle]').length === 4, 'February\'s circles')
  expect(q(`[data-plan-goal-fold="${g}"]`)).toBeNull()
  await page.unmount()
})

it('opens a linked habit\'s note without a record to write through, so the day is created', async () => {
  const { checkInItems } = await import('./planCheckIn')
  const { dayNote } = await import('../habits/dayNoteStore')
  const series = { id: 'gym', title: 'Gym', habit: true } as never
  const standIn = { id: occurrenceId('gym', today), series_id: 'gym', occurrence_date: today, due: { date: today } } as never
  const items = checkInItems({ mark: 'open', series }, { task: standIn, day: today, status: 'pending', linked: true, standIn: true }, today)
  const note = items.find((i) => i.id === 'note') as { onSelect: () => void }
  note.onSelect()
  expect(dayNote.get()).toEqual({ seriesId: 'gym', date: today, occurrenceDate: today })
})

it('keeps a weekly habit\'s circles under their week in the Plan tab\'s Month', async () => {
  const g = await goal()
  const swim = await habit('Swim', { habit_target: 2, habit_period: 'week' })
  await setGoalLink(g, 'habit', swim)
  const page = await render(<GoalsScreen tab="plan" />)
  await waitFor(() => !!q('[data-plan-length]'), 'switch')
  await click([...q('[data-plan-length]')!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Month')!)
  await waitFor(() => qa('[data-plan-week="2026-01-12"] [data-plan-circle]').length === 2, 'week circles')
  expect(qa('[data-plan-month-extras] [data-plan-circle]')).toHaveLength(0)
  await page.unmount()
})

it('unticks a finished habit\'s last day by reopening the habit', async () => {
  const { setLinkedDay } = await import('../../lib/goalPlanActions')
  const gym = await habit('Gym')
  await updateTask(gym, { due: { date: '2026-01-13' }, completed_at: Date.parse('2026-01-13T09:00:00') })
  await setLinkedDay(gym, '2026-01-13', 'clear', today)
  expect((await db.tasks.get(gym))!.completed_at).toBeNull()
})

it('drags a month\'s sector task onto a day of a folded week, opening the month\'s weeks while it drags', async () => {
  const g = await goal()
  const label = 'l-speech'
  await db.labels.put({ id: label, name: 'Speech', color: null, deleted_at: null } as never)
  const speech = await createTask({ title: 'Write the speech' })
  await updateTask(speech, { labels: [label], sector: '2026-01' })
  await setGoalLink(g, 'label', label)
  const page = await render(<GoalPage id={g} />)
  await waitFor(() => !!q(`[data-plan-sector-item="${speech}"]`), 'sector row')
  expect(q('[data-plan-day="2026-01-28"]')).toBeNull()
  const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 10 }
  await act(async () => { q(`[data-plan-sector-item="${speech}"]`)!.dispatchEvent(new PointerEvent('pointerdown', init)) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 80 })) })
  await waitFor(() => !!q('[data-plan-day="2026-01-28"]'), 'folded week opens')
  expect(q('[data-plan-day="2026-02-04"]')).toBeNull()
  document.elementFromPoint = () => q('[data-plan-day="2026-01-28"]')
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 90 })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: 90 })) })
  await waitFor(async () => (await db.tasks.get(speech))?.due?.date === '2026-01-28', 'due set')
  await waitFor(() => !!q('[data-plan-day="2026-01-28"] [data-plan-item]'), 'on its day, its week still open')
  expect(q('[data-plan-day="2026-01-21"]')).toBeNull()
  // The landing week is the plan's own choice now: it folds like any other.
  await click(q('[data-plan-week="2026-01-26"] button[aria-expanded="true"]')!)
  await waitFor(() => !q('[data-plan-day="2026-01-28"]'), 'folds again')
  await page.unmount()
})

// PR 227 review: a month's sector task of a goal folded elsewhere, dropped on a day, is seen there.
it('opens a goal folded in another month once a drop gives it a heading', async () => {
  const g = await createGoal({ title: 'Wedding ready', start_date: '2026-01-12', target_date: '2026-03-31' })
  const wedding = await createProject({ name: 'Wedding' })
  await createTask({ title: 'Book the band', project_id: wedding, due: { date: '2026-01-15' } })
  await setGoalLink(g, 'project', wedding)
  const label = 'l-speech'
  await db.labels.put({ id: label, name: 'Speech', color: null, deleted_at: null } as never)
  const speech = await createTask({ title: 'Write the speech' })
  await updateTask(speech, { labels: [label], sector: '2026-02' })
  await setGoalLink(g, 'label', label)
  // An unrelated goal, folded in January too, with only monthly circles in February: it keeps its fold.
  const other = await createGoal({ title: 'Read more', start_date: '2026-01-12', target_date: '2026-03-31' })
  const books = await createProject({ name: 'Books' })
  await createTask({ title: 'Buy a book', project_id: books, due: { date: '2026-01-16' } })
  await setGoalLink(other, 'project', books)
  await setGoalLink(other, 'habit', await habit('Read a chapter', { habit_target: 4, habit_period: 'month' }))
  const page = await render(<GoalsScreen tab="plan" />)
  await waitFor(() => !!q('[data-plan-length]'), 'switch')
  await click([...q('[data-plan-length]')!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Month')!)
  await waitFor(() => !!q(`[data-plan-goal-fold="${g}"]`) && !!q(`[data-plan-goal-fold="${other}"]`), 'the goal headings')
  await click(q(`[data-plan-goal-fold="${g}"]`)!)
  await click(q(`[data-plan-goal-fold="${other}"]`)!)
  await click(q('[data-plan-next]')!)
  await waitFor(() => !!q(`[data-plan-month-extras] [data-plan-sector-item="${speech}"]`), 'February\'s sector task')
  const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 10 }
  await act(async () => { q(`[data-plan-sector-item="${speech}"]`)!.dispatchEvent(new PointerEvent('pointerdown', init)) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 80 })) })
  await waitFor(() => !!q('[data-plan-day="2026-02-10"]'), 'the days open while it drags')
  document.elementFromPoint = () => q('[data-plan-day="2026-02-10"]')
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 90 })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: 90 })) })
  await waitFor(async () => (await db.tasks.get(speech))?.due?.date === '2026-02-10', 'due set')
  await waitFor(() => !!q(`[data-plan-goal="${g}"] [data-plan-item="${speech}"]`), 'seen under its goal')
  expect(q(`[data-plan-goal-fold="${g}"]`)!.getAttribute('aria-expanded')).toBe('true')
  // A later edit that gives the other goal a heading leaves its fold as it was.
  await createTask({ title: 'Return the book', project_id: books, due: { date: '2026-02-12' } })
  await waitFor(() => q(`[data-plan-goal-fold="${other}"]`)?.getAttribute('aria-expanded') === 'false', 'the other goal headed, still folded')
  // Linking it later to the dropped task's label matches the old landing no more: the landing is done.
  const tally = q(`[data-plan-goal="${other}"] [data-plan-goal-tally]`)!.textContent
  await setGoalLink(other, 'label', label)
  await waitFor(() => q(`[data-plan-goal="${other}"] [data-plan-goal-tally]`)?.textContent !== tally, 'the other goal counts the speech')
  expect(q(`[data-plan-goal-fold="${other}"]`)!.getAttribute('aria-expanded')).toBe('false')
  await click(q('[data-plan-prev]')!)
  await waitFor(() => q(`[data-plan-goal-fold="${other}"]`)?.getAttribute('aria-expanded') === 'false', 'the other goal still folded in January')
  await page.unmount()
})

it('shows a week the month cuts in the Plan tab\'s Month when only its circles are there', async () => {
  const g = await createGoal({ title: 'Late start', start_date: '2026-01-26', target_date: '2026-02-08' })
  const swim = await habit('Swim', { habit_target: 2, habit_period: 'week' })
  await setGoalLink(g, 'habit', swim)
  const page = await render(<GoalsScreen tab="plan" />)
  await waitFor(() => !!q('[data-plan-length]'), 'switch')
  await click([...q('[data-plan-length]')!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Month')!)
  await waitFor(() => qa('[data-plan-week="2026-01-26"] [data-plan-circle]').length === 2, 'boundary week circles')
  await page.unmount()
})

it('lets a month\'s circles under an earlier month\'s heading take a day', async () => {
  const g = await createGoal({ title: 'To March', start_date: '2026-01-12', target_date: '2026-03-01' })
  const read = await habit('Read', { habit_target: 2, habit_period: 'month' })
  await setGoalLink(g, 'habit', read)
  const page = await render(<GoalPage id={g} />)
  await waitFor(() => qa('[data-plan-circle]').length === 6, 'circles')
  expect(qa('button[data-plan-circle="empty"]')).toHaveLength(6)
  await page.unmount()
})

it('shows the days of a folded month on the Plan tab while a sector task drags', async () => {
  const g = await goal()
  const label = 'l-speech'
  await db.labels.put({ id: label, name: 'Speech', color: null, deleted_at: null } as never)
  const speech = await createTask({ title: 'Write the speech' })
  await updateTask(speech, { labels: [label], sector: '2026-01' })
  await setGoalLink(g, 'label', label)
  const page = await render(<GoalsScreen tab="plan" />)
  await waitFor(() => !!q('[data-plan-length]'), 'switch')
  await click([...q('[data-plan-length]')!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Month')!)
  await waitFor(() => !!q(`[data-plan-sector-item="${speech}"]`), 'sector row')
  expect(q('[data-plan-day="2026-01-28"]')).toBeNull()
  const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 10 }
  await act(async () => { q(`[data-plan-sector-item="${speech}"]`)!.dispatchEvent(new PointerEvent('pointerdown', init)) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 80 })) })
  await waitFor(() => !!q('[data-plan-day="2026-01-28"]'), 'days to drop on')
  await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: 80 })) })
  await page.unmount()
})

// PR 218 review: ending a plan check-in that holds activities offers to remove them, as Habits does.
it('clearing or unticking a plan check-in with activities offers to remove them', async () => {
  const { checkInItems } = await import('./planCheckIn')
  const { completeItem } = await import('./planLinked')
  const { setLinkedDay } = await import('../../lib/goalPlanActions')
  const { createActivity, logActivity } = await import('../../lib/activityActions')
  const { bulkToast } = await import('../bulk/toastStore')
  const salad = await habit('Salad bar')
  const fish = await createActivity({ title: 'Fish', unit: 'g', serving: 100 })
  const record = occurrenceId(salad, today)
  const standIn = { id: record, series_id: salad, occurrence_date: today, due: { date: today } } as never
  const item = { task: standIn, day: today, status: 'pending', linked: true, standIn: true } as never
  const checkedIn = async () => {
    await setLinkedDay(salad, today, 'done', today)
    await logActivity(fish, { add: 150 }, { today, checkin: record })
    return { mark: 'done', series: (await db.tasks.get(salad))! } as never
  }
  const clear = checkInItems(await checkedIn(), item, today).find((i) => i.id === 'clear') as { onSelect: () => void }
  clear.onSelect()
  await waitFor(() => bulkToast()?.action?.label === 'Remove its activity', 'the menu\'s toast')
  completeItem(item, false, await checkedIn(), today)
  await waitFor(() => bulkToast()?.action?.label === 'Remove its # activities'.replace('#', '2'), 'the untick\'s toast')
})
