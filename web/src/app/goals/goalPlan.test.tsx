// @vitest-environment happy-dom
// A goal's plan on its page (fork change goal-plans, task 4.5): weeks to the end date with
// this week open, a day's + plans a habit's check-in, the row's menu takes it off, and a
// goal without an end date has no plan.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { addDaysISO, logicalToday } from '../../lib/dates'
import { db } from '../../lib/db'
import { createGoal } from '../../lib/goalActions'
import { occurrenceId } from '../../lib/ids'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { planOnDays, unplan } from '../../lib/goalPlanActions'
import { setDayNote, skipToday } from '../../lib/habitActions'
import { topUndo, undoBatch } from '../../lib/undo'
import { act } from 'react'
import { click, render, type, waitFor } from '../../ui/test-utils'
import { GoalPage } from './GoalPage'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { vi.unstubAllGlobals() })

const q = (s: string) => document.querySelector<HTMLElement>(s)

it('checks off a child task from its parent without changing the assignment', async () => {
  const today = logicalToday()
  const parent = await createGoal({ title: 'Fitness', start_date: today, target_date: today })
  const child = await createGoal({ title: 'Run', start_date: today, target_date: today, parent_id: parent })
  const id = await createTask({ title: 'Training' })
  await planOnDays(child, { kind: 'task', id }, [today], { today })
  const page = await render(<GoalPage id={parent} />)
  const row = `[data-plan-item="${id}"]`
  await waitFor(() => !!q(row), 'inherited task')
  await click(q(`${row} [data-plan-check]`)!)
  await waitFor(() => q(row)?.dataset.planStatus === 'kept', 'kept on parent')
  expect(await db.tasks.get(id)).toMatchObject({ plan_goal_id: child, completed_at: expect.any(Number) })
  await click(q(`${row} [aria-label="Menu for Training"]`)!)
  await waitFor(() => !!q('[role="menu"]'), 'item menu')
  expect(q('[role="menu"]')?.textContent).not.toContain('Remove from plan')
  await page.unmount()
})

it('lists the weeks to the end date, this week open with seven days, and no score', async () => {
  const today = logicalToday()
  const id = await createGoal({ title: 'Body fat 19%', start_date: today, target_date: addDaysISO(today, 27) })
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!q('[data-goal-plan]'), 'plan')
  const weeks = document.querySelectorAll('[data-plan-week]')
  expect(weeks.length).toBeGreaterThanOrEqual(4)
  expect(weeks.length).toBeLessThanOrEqual(5)
  expect(weeks[0].querySelectorAll('[data-plan-day]')).toHaveLength(7)
  expect(weeks[1].querySelectorAll('[data-plan-day]')).toHaveLength(0)
  expect(q('[data-plan-score]')).toBeNull()
  // Two actions in the header, the chart above the plan (goal-plan-months).
  expect([...q('[data-goal-page] header, [data-page-header]')?.querySelectorAll('button') ?? []].map((b) => b.textContent || b.getAttribute('aria-label'))).toEqual(['Edit', 'Plan', 'More actions'])
  expect(q('[aria-label="Progress over time"]')!.compareDocumentPosition(q('[data-goal-plan]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  await page.unmount()
})

it('plans a habit check-in from a day\'s +, and removing it takes it off', async () => {
  const today = logicalToday()
  const gym = await createTask({ title: 'Gym', recurrence: 'every day', due: { date: today } })
  await updateTask(gym, { habit: true })
  const id = await createGoal({ title: 'Body fat 19%', start_date: today, target_date: addDaysISO(today, 27) })
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!q(`[data-plan-add="${today}"]`), 'today +')
  await click(q(`[data-plan-add="${today}"]`)!)
  await waitFor(() => [...document.querySelectorAll('[role="option"]')].some((o) => o.textContent?.includes('Gym')), 'Gym offered')
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes('Gym'))!)
  const record = occurrenceId(gym, today)
  await waitFor(() => !!q(`[data-plan-day="${today}"] [data-plan-item="${record}"]`), 'planned')
  expect((await db.tasks.get(record))!.plan_goal_id).toBe(id)
  await unplan(record)
  await waitFor(() => !q(`[data-plan-item="${record}"]`), 'removed')
  await page.unmount()
})

it('a goal without an end date has no plan', async () => {
  const id = await createGoal({ title: 'Sleep', start_date: null, target_date: null })
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!q('[data-goal-page]'), 'page')
  expect(q('[data-goal-plan]')).toBeNull()
  expect(q('[data-goal-plan-action]')).toBeNull()
  await page.unmount()
})

it('Add to plan chooses its source like the Calendar: Habits first, then a project\'s open tasks only', async () => {
  const { GoalPlanPanel } = await import('./GoalPlanPanel')
  const { createProject } = await import('../../lib/ops')
  const today = logicalToday()
  const gym = await createTask({ title: 'Gym', recurrence: 'every day', due: { date: today } })
  await updateTask(gym, { habit: true })
  const fitness = await createProject({ name: 'Fitness' })
  await createTask({ title: 'Book a PT session', project_id: fitness })
  await createTask({ title: 'Buy milk' })
  const id = await createGoal({ title: 'Body fat 19%', start_date: today, target_date: addDaysISO(today, 27) })
  const page = await render(<GoalPlanPanel goalId={id} />)
  const rows = () => [...document.querySelectorAll('[data-plan-source-row]')].map((r) => r.textContent)
  await waitFor(() => rows().includes('Gym'), 'habits listed')
  expect(q('[data-plan-source]')!.getAttribute('data-plan-source')).toBe('habits')
  expect(rows()).not.toContain('Buy milk')
  await click(q('[data-plan-source]')!)
  await waitFor(() => [...document.querySelectorAll('[role="option"]')].some((o) => o.textContent?.includes('Fitness')), 'Fitness offered')
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes('Fitness'))!)
  await waitFor(() => rows().includes('Book a PT session'), 'project tasks')
  expect(rows()).toEqual(['Book a PT session'])
  await page.unmount()
})

it('Find reaches a task past the source\'s first 200, and hides the rest (goal-plan-sources)', async () => {
  const { GoalPlanPanel } = await import('./GoalPlanPanel')
  const { createProject } = await import('../../lib/ops')
  const today = logicalToday()
  const fitness = await createProject({ name: 'Fitness' })
  // 210 errands due first, so the PT session sorts past the limit.
  for (let i = 0; i < 210; i++) await createTask({ title: `Errand ${i}`, project_id: fitness, due: { date: today } })
  await createTask({ title: 'Book a PT session', project_id: fitness, due: { date: addDaysISO(today, 20) } })
  const id = await createGoal({ title: 'Body fat 19%', start_date: today, target_date: addDaysISO(today, 27) })
  const page = await render(<GoalPlanPanel goalId={id} />)
  const rows = () => [...document.querySelectorAll('[data-plan-source-row]')].map((r) => r.textContent)
  await click(q('[data-plan-source]')!)
  await waitFor(() => [...document.querySelectorAll('[role="option"]')].some((o) => o.textContent?.includes('Fitness')), 'Fitness offered')
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes('Fitness'))!)
  await waitFor(() => rows().length === 200, 'the first 200')
  expect(rows()).not.toContain('Book a PT session')
  await type(document.querySelector<HTMLInputElement>('input[type="search"]')!, 'PT session')
  await waitFor(() => rows().length === 1, 'one match')
  expect(rows()).toEqual(['Book a PT session'])
  await page.unmount()
}, 60_000)

it('a plan over more than one month has a heading per month above its weeks; within one month, none (goal-plan-months)', async () => {
  const today = logicalToday()
  const id = await createGoal({ title: 'Read 12 books', start_date: today, target_date: addDaysISO(today, 75) })
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!q('[data-goal-plan]'), 'plan')
  const months = [...document.querySelectorAll<HTMLElement>('[data-plan-month]')]
  expect(months.length).toBeGreaterThanOrEqual(3)
  // Each heading comes right before the first week that starts in its month, in order.
  const weeks = [...document.querySelectorAll<HTMLElement>('[data-plan-week]')]
  for (const m of months) {
    const first = weeks.find((w) => w.dataset.planWeek!.startsWith(m.dataset.planMonth!))!
    expect(m.nextElementSibling).toBe(first)
    expect(m.textContent).toContain(new Date(`${m.dataset.planMonth}-01T12:00:00`).toLocaleString('en', { month: 'long' }))
  }
  expect(months.map((m) => m.dataset.planMonth)).toEqual([...months.map((m) => m.dataset.planMonth)].sort())
  // Nothing planned yet: no month has a score to show.
  expect(q('[data-plan-month-score]')).toBeNull()
  // Headings nest: Plan h2, months h3, weeks h4.
  expect(q('[data-goal-plan] h2')?.textContent).toContain('Plan')
  expect(months.every((m) => m.tagName === 'H3')).toBe(true)
  expect(weeks.every((w) => w.querySelector('h4') && !w.querySelector('h2, h3'))).toBe(true)
  await page.unmount()
  // A plan of one week has no month heading.
  const short = await createGoal({ title: 'This week', start_date: today, target_date: today })
  const again = await render(<GoalPage id={short} />)
  await waitFor(() => document.querySelectorAll('[data-plan-week]').length === 1, 'one week')
  expect(q('[data-plan-month]')).toBeNull()
  // Without months, weeks sit straight under Plan: h3.
  expect(q('[data-plan-week] h3')).not.toBeNull()
  await again.unmount()
})

it('ticks this week from today on and another day, plans a habit on all of them from the bar, and the ticks clear (goal-plan-days)', async () => {
  const today = logicalToday()
  const gym = await createTask({ title: 'Gym', recurrence: 'every day', due: { date: today } })
  await updateTask(gym, { habit: true })
  const id = await createGoal({ title: 'Body fat 19%', start_date: today, target_date: addDaysISO(today, 27) })
  const page = await render(<GoalPage id={id} />)
  const week = () => document.querySelectorAll('[data-plan-week]')[0]
  await waitFor(() => !!week()?.querySelector('[data-plan-tick-group]'), 'the week tick')
  await click(week().querySelector<HTMLElement>('[data-plan-tick-group]')!)
  const ahead = [...week().querySelectorAll<HTMLElement>('[data-plan-day]')].map((d) => d.dataset.planDay!).filter((d) => d >= today)
  await waitFor(() => !!q('[data-plan-picked]'), 'the bar')
  expect(q('[data-plan-picked-count]')!.textContent).toBe(ahead.length === 1 ? '1 day' : `${ahead.length} days`)
  // Every day of the week now shows its tick, the past ones unticked.
  for (const d of week().querySelectorAll<HTMLInputElement>('[data-plan-tick]')) expect(d.checked).toBe(d.dataset.planTick! >= today)
  await click(q('[data-plan-picked-plan]')!)
  await waitFor(() => [...document.querySelectorAll('[role="option"]')].some((o) => o.textContent?.includes('Gym')), 'Gym offered')
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes('Gym'))!)
  for (const d of ahead) await waitFor(async () => (await db.tasks.get(occurrenceId(gym, d)))?.plan_goal_id === id, `planned on ${d}`)
  await waitFor(() => !q('[data-plan-picked]'), 'the ticks cleared')
  await page.unmount()
})

it("a month's tick takes every one of its days from today on, also those in a week that began the month before (goal-plan-days)", async () => {
  const today = logicalToday()
  const id = await createGoal({ title: 'Read 12 books', start_date: today, target_date: addDaysISO(today, 75) })
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => document.querySelectorAll('[data-plan-month]').length > 1, 'the months')
  const month = document.querySelectorAll<HTMLElement>('[data-plan-month]')[1]
  const key = month.dataset.planMonth!
  await click(month.querySelector<HTMLElement>('[data-plan-tick-group]')!)
  await waitFor(() => !!q('[data-plan-picked]'), 'the bar')
  let n = 0
  for (let d = today; d <= addDaysISO(today, 75); d = addDaysISO(d, 1)) if (d.startsWith(key)) n++
  expect(q('[data-plan-picked-count]')!.textContent).toBe(`${n} days`)
  await page.unmount()
})

it('the ticks are the open page\'s: leaving the goal and coming back shows none (goal-plan-days)', async () => {
  const today = logicalToday()
  const id = await createGoal({ title: 'Body fat 19%', start_date: today, target_date: addDaysISO(today, 27) })
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!q(`[data-plan-tick="${today}"]`), 'the day tick')
  await click(q(`[data-plan-tick="${today}"]`)!)
  await waitFor(() => !!q('[data-plan-picked]'), 'the bar')
  await page.unmount()
  const again = await render(<GoalPage id={id} />)
  await waitFor(() => !!q(`[data-plan-tick="${today}"]`), 'the plan again')
  expect(q('[data-plan-picked]')).toBeNull()
  expect((q(`[data-plan-tick="${today}"]`) as HTMLInputElement).checked).toBe(false)
  await again.unmount()
})

// goal-plan-check-ins: a check-in on the plan shows its day's mark, and its menu sets the day.
const menuItem = (label: string) => [...document.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]')].find((m) => m.textContent?.trim() === label) ?? null

async function plannedGym() {
  const today = logicalToday()
  const gym = await createTask({ title: 'Gym', recurrence: 'every day', due: { date: today } })
  await updateTask(gym, { habit: true })
  const id = await createGoal({ title: 'Body fat 19%', start_date: today, target_date: addDaysISO(today, 27) })
  await planOnDays(id, { kind: 'habit', id: gym }, [today], { today })
  return { today, gym, id, record: occurrenceId(gym, today) }
}

it('a check-in failed on Today shows the failed mark and "Failed" on the plan (goal-plan-check-ins)', async () => {
  const { today, gym, id, record } = await plannedGym()
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!q(`[data-plan-item="${record}"]`), 'planned')
  expect(q(`[data-plan-item="${record}"] [data-plan-mark]`)!.dataset.planMark).toBe('open')
  await skipToday(gym, { today, failed: true })
  await waitFor(() => q(`[data-plan-item="${record}"] [data-plan-mark]`)?.dataset.planMark === 'failed', 'failed mark')
  expect(q(`[data-plan-item="${record}"] [data-ring="failed"]`)).not.toBeNull()
  // The mark says it, as on Habits: no word beside the row.
  expect(q(`[data-plan-item="${record}"]`)!.textContent).not.toMatch(/Failed|Missed/)
  expect(q(`[data-plan-item="${record}"] [data-plan-check]`)!.getAttribute('aria-label')).toBe('Gym: failed')
  await page.unmount()
})

it('right-clicking a check-in opens its day menu: Failed marks it, Undo opens it again, Note… opens the day\'s note (goal-plan-check-ins)', async () => {
  const { id, record } = await plannedGym()
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!q(`[data-plan-item="${record}"]`), 'planned')
  const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
  act(() => { q(`[data-plan-item="${record}"]`)!.dispatchEvent(e) })
  expect(e.defaultPrevented).toBe(true)
  await waitFor(() => !!menuItem('Failed'), 'the menu')
  for (const label of ['Done', 'Tiny version', 'Skipped', 'Note…', 'Move to…', 'Remove from plan']) expect(menuItem(label), label).not.toBeNull()
  await click(menuItem('Failed')!)
  await waitFor(async () => !!(await db.tasks.get(record))?.failed, 'failed')
  await waitFor(() => q(`[data-plan-item="${record}"] [data-plan-mark]`)?.dataset.planMark === 'failed', 'failed mark')
  // The clock stands still here, so planning and Failed share a time: undo Failed's own batch, not whichever sorts first.
  // The step's undo entry is stored after the day it changed: wait for it too.
  const failedStep = async () => topUndo((await db.assistantUndo.toArray()).filter((u) => u.label === 'Marked Gym as failed'))
  await waitFor(async () => !!(await failedStep()), 'the Failed step')
  const step = (await failedStep())!
  await undoBatch(step.id)
  await waitFor(() => q(`[data-plan-item="${record}"] [data-plan-mark]`)?.dataset.planMark === 'open', 'open again')
  act(() => { q(`[data-plan-item="${record}"]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })) })
  await waitFor(() => !!menuItem('Note…'), 'the menu again')
  await click(menuItem('Note…')!)
  await waitFor(() => !!q('[data-testid="day-note"]'), 'the day\'s note')
  await page.unmount()
})

// PR 192 review: a check-in of a habit in another workspace opens its note too.
it('Note… opens the day\'s note for a check-in of a habit in another workspace (goal-plan-check-ins)', async () => {
  const base = { icon: '', color: 'gray', role: 'owner', ownerId: 'u1' }
  await db.workspaces.bulkPut([{ id: 'w-home', name: 'Personal', default: true, ...base }, { id: 'w-work', name: 'Work', default: false, ...base }] as never[])
  const { gym, id, record } = await plannedGym()
  await db.tasks.update(gym, { workspace_id: 'w-work' })
  await db.tasks.update(record, { workspace_id: 'w-work' })
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!q(`[data-plan-item="${record}"]`), 'planned')
  act(() => { q(`[data-plan-item="${record}"]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })) })
  await waitFor(() => !!menuItem('Note…'), 'the menu')
  await click(menuItem('Note…')!)
  await waitFor(() => !!q('[data-testid="day-note"]'), 'the day\'s note')
  await page.unmount()
})

// PR 192 review: after "This and following", a check-in logged before still belongs to the first
// series (here tomorrow's, moved onto today and done): Note… opens its own note, not the state
// picker of the new series' day.
it('Note… after a split opens the logged check-in\'s own note (goal-plan-check-ins)', async () => {
  const today = logicalToday()
  const tomorrow = addDaysISO(today, 1)
  const gym = await createTask({ title: 'Gym', recurrence: 'every day', due: { date: today } })
  await updateTask(gym, { habit: true })
  const id = await createGoal({ title: 'Body fat 19%', start_date: today, target_date: addDaysISO(today, 27) })
  await planOnDays(id, { kind: 'habit', id: gym }, [tomorrow], { today })
  const record = occurrenceId(gym, tomorrow)
  await db.tasks.update(record, { due: { date: today }, completed_at: Date.now() })
  const { splitFromOccurrence } = await import('../../lib/seriesSplitActions')
  expect(await splitFromOccurrence(gym, tomorrow, { due: { date: tomorrow, time: '07:00' } }, { today })).not.toBeNull()
  expect((await db.tasks.get(record))?.series_id).toBe(gym)
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!q(`[data-plan-item="${record}"]`), 'planned')
  act(() => { q(`[data-plan-item="${record}"]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })) })
  await waitFor(() => !!menuItem('Note…'), 'the menu')
  await click(menuItem('Note…')!)
  await waitFor(() => !!q('[data-testid="day-note"]'), 'the day\'s note')
  expect(q('[data-day-note-state]')).toBeNull()
  await page.unmount()
})

// PR 192 review: and an open one's Done in that note writes that very record.
it('Done in the note of an open check-in after a split writes that check-in (goal-plan-check-ins)', async () => {
  const today = logicalToday()
  const tomorrow = addDaysISO(today, 1)
  const gym = await createTask({ title: 'Gym', recurrence: 'every day', due: { date: today } })
  await updateTask(gym, { habit: true })
  const id = await createGoal({ title: 'Body fat 19%', start_date: today, target_date: addDaysISO(today, 27) })
  await planOnDays(id, { kind: 'habit', id: gym }, [tomorrow], { today })
  const record = occurrenceId(gym, tomorrow)
  await db.tasks.update(record, { due: { date: today } })
  const { splitFromOccurrence } = await import('../../lib/seriesSplitActions')
  const split = await splitFromOccurrence(gym, tomorrow, { due: { date: tomorrow, time: '07:00' } }, { today })
  expect(split).not.toBeNull()
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!q(`[data-plan-item="${record}"]`), 'planned')
  act(() => { q(`[data-plan-item="${record}"]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })) })
  await waitFor(() => !!menuItem('Note…'), 'the menu')
  await click(menuItem('Note…')!)
  await waitFor(() => !!q('[data-day-note-state]'), 'the state picker')
  await click([...document.querySelectorAll<HTMLButtonElement>('[data-day-note-state] button')].find((b) => b.textContent === 'Done')!)
  await waitFor(async () => !!(await db.tasks.get(record))?.completed_at, 'the check-in done')
  expect(await db.tasks.get(occurrenceId(split!.id, tomorrow))).toBeUndefined()
  await page.unmount()
})

// PR 192 review: an open check-in whose day has passed still tells a screen reader it was missed.
it('an open check-in on a past day reads "Missed" to a screen reader, with no word on screen (goal-plan-check-ins)', async () => {
  const today = logicalToday()
  const yesterday = addDaysISO(today, -1)
  const gym = await createTask({ title: 'Gym', recurrence: 'every day', due: { date: yesterday } })
  await updateTask(gym, { habit: true })
  const id = await createGoal({ title: 'Body fat 19%', start_date: yesterday, target_date: addDaysISO(today, 27) })
  await planOnDays(id, { kind: 'habit', id: gym }, [yesterday], { today })
  const record = occurrenceId(gym, yesterday)
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!q(`[data-plan-item="${record}"]`), 'planned')
  expect(q(`[data-plan-item="${record}"] [data-plan-status-word]`)?.textContent).toBe('Missed')
  expect(q(`[data-plan-item="${record}"] [data-plan-status-word]`)!.className).toContain('sr-only')
  await page.unmount()
})

// goal-plan-notes: a check-in's note shows in its row.
it('a check-in\'s note shows under its title on the plan (goal-plan-notes)', async () => {
  const { gym, today, id, record } = await plannedGym()
  await skipToday(gym, { today, failed: true })
  await setDayNote(record, 'Knee **sore**, rested')
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!q(`[data-plan-item="${record}"] [data-plan-checkin-note]`), 'the note')
  expect(q(`[data-plan-item="${record}"] [data-plan-checkin-note]`)!.textContent).toBe('Knee sore, rested')
  await page.unmount()
})

// goal-plan-pie: the plan's, month's and week's percentages each have a pie beside them.
it('the plan\'s and each week\'s percentage has a pie beside it (goal-plan-pie)', async () => {
  const { gym, today, id, record } = await plannedGym()
  await skipToday(gym, { today })
  await db.tasks.update(record, { skipped: false })
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!q('[data-plan-score] [data-plan-pie] [data-progress-pie]'), 'the plan\'s pie')
  expect(q('[data-plan-score]')!.textContent).toBe('100%')
  expect(q('[data-plan-week] [data-group-detail] [data-plan-pie] [data-progress-pie]')).not.toBeNull()
  await page.unmount()
})

// goal-plan-pie-planned: a week planned ahead reads 0 of 3 by an empty pie while folded, and fills as items are kept.
it('a week planned ahead shows 0 of 3 and an empty pie, then 1 of 3 once one is done (goal-plan-pie-planned)', async () => {
  const today = logicalToday()
  const day = addDaysISO(today, 7)
  const id = await createGoal({ title: 'Run a 10k', start_date: today, target_date: addDaysISO(today, 27) })
  const runs: string[] = []
  for (const title of ['Intervals', 'Long run', 'Easy run']) {
    const task = await createTask({ title })
    await updateTask(task, { due: { date: day }, plan_goal_id: id })
    runs.push(task)
  }
  const page = await render(<GoalPage id={id} />)
  const week = () => [...document.querySelectorAll<HTMLElement>('[data-plan-week]')].find((w) => w.querySelector('[data-group-detail]')?.textContent?.includes('of 3'))
  await waitFor(() => !!week(), 'the planned week')
  expect(week()!.querySelector('[data-plan-item]')).toBeNull()
  expect(week()!.querySelector('[data-group-detail]')!.textContent).toContain('0 of 3 · 0%')
  expect(week()!.querySelector('[data-group-detail] [data-plan-pie] [data-progress-pie]')).not.toBeNull()
  await updateTask(runs[0], { completed_at: Date.now() })
  await waitFor(() => !!week()?.querySelector('[data-group-detail]')?.textContent?.includes('1 of 3 · 33%'), 'one kept')
  await page.unmount()
})

// PR 192 review: with no word beside rows, a task's tick still shows a missed day: a grey tick when
// done after its day, a dashed red circle when its day passed open.
it('a task done after its planned day has a grey tick, and one left open a dashed red circle (goal-plan-check-ins)', async () => {
  const today = logicalToday()
  const yesterday = addDaysISO(today, -1)
  const id = await createGoal({ title: 'Body fat 19%', start_date: addDaysISO(today, -2), target_date: addDaysISO(today, 27) })
  const late = await createTask({ title: 'Book a scan' })
  const open = await createTask({ title: 'Call the clinic' })
  await planOnDays(id, { kind: 'task', id: late }, [yesterday], { today })
  await planOnDays(id, { kind: 'task', id: open }, [yesterday], { today })
  await updateTask(late, { completed_at: Date.now() })
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!q(`[data-plan-item="${late}"] [data-plan-tick]`), 'planned')
  const tick = (task: string) => q(`[data-plan-item="${task}"] [data-plan-tick]`)!
  expect(tick(late).dataset.planTick).toBe('missed')
  expect(tick(late).className).toContain('bg-faint')
  expect(tick(late).className).not.toContain('bg-accent')
  expect(tick(open).className).toContain('border-dashed')
  await page.unmount()
})

it('a project lists its sub-projects beneath it with their tasks, each folding on its own (goal-plan-project-tree)', async () => {
  const { GoalPlanPanel } = await import('./GoalPlanPanel')
  const { createProject } = await import('../../lib/ops')
  const today = logicalToday()
  const home = await createProject({ name: 'Home' })
  const kitchen = await createProject({ name: 'Kitchen', parent_id: home })
  const sink = await createProject({ name: 'Sink', parent_id: kitchen })
  const garden = await createProject({ name: 'Garden', parent_id: home })
  await createTask({ title: 'Call the plumber', project_id: home })
  await createTask({ title: 'Mow the lawn', project_id: garden })
  await createTask({ title: 'Paint the walls', project_id: kitchen })
  await createTask({ title: 'Fix the tap', project_id: sink })
  const id = await createGoal({ title: 'Finish the house', start_date: today, target_date: addDaysISO(today, 27) })
  const page = await render(<GoalPlanPanel goalId={id} />)
  const rows = () => [...document.querySelectorAll('[data-plan-source-row]')].map((r) => r.textContent)
  const fold = (p: string) => q(`[data-plan-subproject="${p}"] > button`)!
  await click(q('[data-plan-source]')!)
  await waitFor(() => [...document.querySelectorAll('[role="option"]')].some((o) => o.textContent === 'Home'), 'Home offered')
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent === 'Home')!)
  await waitFor(() => rows().length === 4, 'the whole tree')
  expect(rows()).toEqual(['Call the plumber', 'Paint the walls', 'Fix the tap', 'Mow the lawn'])
  expect(q(`[data-plan-subproject="${sink}"]`)!.closest(`[data-plan-subproject="${kitchen}"]`)).not.toBeNull()
  await click(fold(sink))
  expect(rows()).toEqual(['Call the plumber', 'Paint the walls', 'Mow the lawn'])
  await click(fold(kitchen))
  expect(rows()).toEqual(['Call the plumber', 'Mow the lawn'])
  await click(fold(kitchen))
  // Kitchen opens as it was: Sink still folded.
  expect(rows()).toEqual(['Call the plumber', 'Paint the walls', 'Mow the lawn'])
  expect(fold(sink).getAttribute('aria-expanded')).toBe('false')
  // Find opens every branch with a match and hides the rest.
  await type(document.querySelector<HTMLInputElement>('input[type="search"]')!, 'tap')
  await waitFor(() => rows().length === 1, 'one match')
  expect(rows()).toEqual(['Fix the tap'])
  // Garden holds no match: its heading goes while searching and comes back after.
  expect(q(`[data-plan-subproject="${garden}"]`)).toBeNull()
  await type(document.querySelector<HTMLInputElement>('input[type="search"]')!, '')
  await waitFor(() => !!q(`[data-plan-subproject="${garden}"]`), 'Garden back')
  await page.unmount()
})

it('a project tree breaks a parent cycle as the sidebar does, never listing the project under itself (goal-plan-project-tree)', async () => {
  const { GoalPlanPanel } = await import('./GoalPlanPanel')
  const { createProject } = await import('../../lib/ops')
  const today = logicalToday()
  const home = await createProject({ name: 'Home' })
  const kitchen = await createProject({ name: 'Kitchen', parent_id: home })
  await createTask({ title: 'Call the plumber', project_id: home })
  await createTask({ title: 'Paint the walls', project_id: kitchen })
  // Two devices moved the projects under each other at once.
  await db.projects.update(home, { parent_id: kitchen })
  const id = await createGoal({ title: 'Finish the house', start_date: today, target_date: addDaysISO(today, 27) })
  const page = await render(<GoalPlanPanel goalId={id} />)
  const rows = () => [...document.querySelectorAll('[data-plan-source-row]')].map((r) => r.textContent)
  await click(q('[data-plan-source]')!)
  await waitFor(() => [...document.querySelectorAll('[role="option"]')].some((o) => o.textContent === 'Home'), 'Home offered')
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent === 'Home')!)
  await waitFor(() => rows().includes('Call the plumber'), 'Home listed')
  expect(q(`[data-plan-subproject="${home}"]`)).toBeNull()
  expect(rows().filter((r) => r === 'Call the plumber')).toHaveLength(1)
  await page.unmount()
})
