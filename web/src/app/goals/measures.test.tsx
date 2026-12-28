// @vitest-environment happy-dom
// The Measures tab, a measure's page and the goal form's measure picker (OpenSpec change measures, 5.1-5.3).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { setGoalsOn } from '../../lib/goalPrefs'
import { loadHelp } from '../../lib/help'
import { useHelpRequest } from '../../lib/helpRequest'
import { createStat } from '../../lib/statActions'
import { createLabel } from '../../lib/labels'
import { createGoal, logGoalMetric, setGoalLink } from '../../lib/goalActions'
import { createMeasure, recordReading } from '../../lib/measureActions'
import { addEffect, createActivity, logActivity } from '../../lib/activityActions'
import { mutate, resetDeviceId } from '../../lib/ops'
import { click, key, render, type, waitFor } from '../../ui/test-utils'
import { MeasureForm } from './MeasureForm'
import { createTrackerSection, setTrackerSection } from '../../lib/trackerSections'
import { GoalForm } from './GoalForm'
import GoalsScreen from './GoalsScreen'
import { categoryOptions } from '../CategoryMenu'
import { MeasurePage } from './MeasurePage'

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
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const button = (label: string, root: ParentNode = document) => [...root.querySelectorAll('button')].find((b) => b.textContent === label)!
const choose = async (sel: string, value: string) => {
  const el = q<HTMLSelectElement>(sel)!
  el.value = value
  el.dispatchEvent(new Event('change', { bubbles: true }))
  await waitFor(() => el.value === value, sel)
}

it('lists measures with their change over four weeks, an improvement when it moves the better way', async () => {
  const id = await createMeasure({ title: 'Body weight', unit: 'kg', kind: 'read', format: 'number', places: 1, direction: 'down' })
  await recordReading(id, '2026-01-04', 84)
  await recordReading(id, '2026-02-01', 81.9)
  const r = await render(<GoalsScreen tab="measures" />)
  await waitFor(() => !!q(`[data-measure-row="${id}"] [data-measure-change]`), 'the row')
  const row = q(`[data-measure-row="${id}"]`)!
  expect(row.querySelector('[data-measure-value]')!.textContent).toBe('81.9 kg')
  const change = row.querySelector('[data-measure-change]')!
  expect(change.textContent).toContain('−2.1 kg')
  expect(change.getAttribute('data-measure-change')).toBe('better')
  expect(row.querySelector('[data-sparkline]')).not.toBeNull()
  await r.unmount()
})

it('keeps habit numbers separate from sorted categories and remembers the choice', async () => {
  const health = await createLabel({ name: 'Health' })
  const sport = await createLabel({ name: 'Sport' })
  const base = { unit: '', kind: 'read', format: 'number', places: 1, direction: 'up' }
  const weight = await createMeasure({ ...base, title: 'Weight', labels: [health] }, 1)
  const distance = await createMeasure({ ...base, title: 'Distance', labels: [health, sport] }, 2)
  const savings = await createMeasure({ ...base, title: 'Savings' }, 3)
  await mutate('task', 'gym', { title: 'Gym', habit: true, recurrence: 'every day', due: { date: '2026-02-01' }, created_at: 1 })
  await createGoal({ title: 'Strength', start_date: '2026-01-01', target_date: null, metric_kind: 'latest', metric_target: 80, metric_measure_id: 'habit:gym:strength' })
  const rows = () => [...document.querySelectorAll<HTMLElement>('[data-measure-row]')].map((r) => r.dataset.measureRow)
  const page = await render(<GoalsScreen tab="measures" />)
  await waitFor(() => rows().length === 4, 'default list')
  expect(rows()).toEqual([weight, distance, savings, 'habit:gym:strength'])
  for (const choice of ['Group by label', 'A–Z']) {
    await click(q('button[aria-label="More actions"]')!)
    await click(q(`[data-menu-label="${choice}"]`)!)
  }
  expect(rows()).toEqual([distance, weight, distance, savings, 'habit:gym:strength'])
  await page.unmount()
  const again = await render(<GoalsScreen tab="measures" />)
  await waitFor(() => rows().length === 5, 'saved preferences')
  expect(rows()).toEqual([distance, weight, distance, savings, 'habit:gym:strength'])
  expect([...document.querySelectorAll('[data-measures-list] section')].map((s) => s.getAttribute('aria-label')))
    .toEqual(['Health', 'Sport', 'No label', 'From habits'])
  await again.unmount()
})

it('shows one line and the guide on an empty tab', async () => {
  const r = await render(<GoalsScreen tab="measures" />)
  await waitFor(() => !!button('How measures work'), 'the empty state')
  expect(button('New measure')).toBeTruthy()
  await r.unmount()
})

it('records a reading, refuses a later day, corrects one and deletes it with Undo', async () => {
  const id = await createMeasure({ title: 'Squat 1RM', unit: 'kg', kind: 'read', format: 'number', places: 1, direction: 'up' })
  const r = await render(<MeasurePage id={id} />)
  await waitFor(() => !!q('[data-measure-record]'), 'the input')
  const field = (label: string) => q('[data-measure-record]')!.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!
  await type(field('Date'), '2026-02-02')
  await type(field('Value'), '90')
  await click(q('[data-measure-record-button]')!)
  await waitFor(() => !!q('[data-measure-error]'), 'refused')
  expect(await db.goalMetricEntries.count()).toBe(0)
  await type(field('Date'), '2026-02-01')
  await type(field('Value'), '92.5 kg')
  await click(q('[data-measure-record-button]')!)
  await waitFor(() => q('[data-measure-now]')!.textContent === '92.5 kg', 'the value')
  const [entry] = await db.goalMetricEntries.toArray()
  expect(entry).toMatchObject({ measure_id: id, date: '2026-02-01', value: 92.5, mode: '' })
  const history = q('[data-measure-history]')!
  await click(button('Edit', history))
  const edit = history.querySelector('form')!
  await type(edit.querySelector<HTMLInputElement>('input[aria-label="Value"]')!, '95')
  await click(button('Save', edit))
  await waitFor(() => q('[data-measure-now]')!.textContent === '95.0 kg', 'corrected')
  await click(button('Edit', q('[data-measure-history]')!))
  // The edit form opens on a later render: wait for its Delete before pressing it.
  await waitFor(() => !!button('Delete', q('[data-measure-history]')!), 'the edit form')
  await click(button('Delete', q('[data-measure-history]')!))
  await waitFor(async () => !!(await db.goalMetricEntries.get(entry.id))?.deleted_at, 'deleted')
  await r.unmount()
})

it('adds to and sets a counted measure; an automatic one has no input', async () => {
  const savings = await createMeasure({ title: 'Savings', unit: '£', kind: 'counted', format: 'number', places: 2, direction: 'up' })
  const r = await render(<MeasurePage id={savings} />)
  await waitFor(() => !!q('[data-measure-add]'), 'the input')
  const value = () => q('[data-measure-record]')!.querySelector<HTMLInputElement>('[data-measure-value-input]')!
  await type(value(), '3000')
  await click(q('[data-measure-set]')!)
  await waitFor(() => q('[data-measure-now]')!.textContent === '£3,000.00', 'set')
  vi.setSystemTime(new Date(2026, 1, 1, 12, 5)) // later than the Set, as a real one is
  await type(value(), '£50')
  await click(q('[data-measure-add]')!)
  await waitFor(() => q('[data-measure-now]')!.textContent === '£3,050.00', 'added')
  expect((await db.goalMetricEntries.toArray()).map((e) => e.mode).sort()).toEqual(['', 'set'])
  await r.unmount()
  const inbox = await createMeasure({ title: 'Inbox', unit: '', kind: 'automatic', format: 'number', places: 0, direction: 'down', auto_source: 'inbox' })
  const a = await render(<MeasurePage id={inbox} />)
  await waitFor(() => !!q(`[data-measure-page="${inbox}"]`), 'the page')
  expect(q('[data-measure-record]')).toBeNull()
  expect(q('[data-measure-fact="value"]')!.textContent).toContain('Tasks in the Inbox')
  await a.unmount()
})

it('creates a goal on a new Squat 1RM measure and one on Gym › strength', async () => {
  const onClose = vi.fn()
  const r = await render(<GoalForm goals={[]} today="2026-02-01" onClose={onClose} />)
  await type(q<HTMLInputElement>('[data-goal-title]')!, 'Squat 1RM')
  await choose('[data-goal-metric-kind]', 'milestone')
  await type(q<HTMLInputElement>('[data-goal-metric-target]')!, '100')
  await type(document.querySelector<HTMLInputElement>('input[placeholder="kg"]')!, 'kg')
  await click(q('[data-goal-save]')!)
  await waitFor(async () => (await db.goals.count()) === 1, 'saved')
  const [measure] = await db.measures.toArray()
  expect(measure).toMatchObject({ title: 'Squat 1RM', unit: 'kg', kind: 'read' })
  expect((await db.goals.toArray())[0].metric_measure_id).toBe(measure.id)
  await r.unmount()

  await mutate('task', 'gym', { title: 'Gym', habit: true, recurrence: 'every day', due: { date: '2026-02-01' }, created_at: 1 })
  const gym = (await db.tasks.get('gym'))!
  const r2 = await render(<GoalForm goals={[]} habits={[gym]} today="2026-02-01" onClose={onClose} />)
  await type(q<HTMLInputElement>('[data-goal-title]')!, 'Strong habit')
  await choose('[data-goal-metric-kind]', 'latest')
  await waitFor(() => !!q('[data-goal-measure]'), 'the picker')
  expect([...q('[data-goal-measure]')!.querySelectorAll('option')].map((o) => o.textContent)).toContain('Gym › strength')
  await choose('[data-goal-measure]', 'habit:gym:strength')
  await type(q<HTMLInputElement>('[data-goal-metric-target]')!, '80')
  await click(q('[data-goal-save]')!)
  await waitFor(async () => (await db.goals.count()) === 2, 'saved')
  expect((await db.goals.toArray()).find((g) => g.title === 'Strong habit')!.metric_measure_id).toBe('habit:gym:strength')
  expect(await db.measures.count()).toBe(1)
  await r2.unmount()
})

it('offers a kept rate over 1, 4 and 12 weeks and keeps a goal\'s 12-week window (PR #78 review)', async () => {
  await mutate('task', 'gym', { title: 'Gym', habit: true, recurrence: 'every day', due: { date: '2026-02-01' }, created_at: 1 })
  const gym = (await db.tasks.get('gym'))!
  const id = await createGoal({ title: 'Keep at it', start_date: '2026-01-01', target_date: null, metric_kind: 'latest', metric_target: 80, metric_measure_id: 'habit:gym:rate:12' })
  const goal = (await db.goals.get(id))!
  const r = await render(<GoalForm goals={[goal]} goal={goal} habits={[gym]} today="2026-02-01" onClose={vi.fn()} />)
  await waitFor(() => !!q('[data-goal-measure]'), 'the picker')
  const options = [...q('[data-goal-measure]')!.querySelectorAll('option')].map((o) => o.textContent)
  expect(options).toEqual(expect.arrayContaining(['Gym › kept rate, 1 week', 'Gym › kept rate, 4 weeks', 'Gym › kept rate, 12 weeks']))
  expect(q<HTMLSelectElement>('[data-goal-measure]')!.value).toBe('habit:gym:rate:12')
  await r.unmount()
})

it('opens the Measures guide from the tab and from a measure\'s page', async () => {
  const { bundle } = await loadHelp()
  expect(bundle.screens.measures?.page).toBe('measures')
  let asked: string | undefined
  function Probe() { asked = useHelpRequest()?.screen; return null }
  const id = await createMeasure({ title: 'Sleep', unit: '', kind: 'read', format: 'duration', places: 0, direction: 'up' })
  for (const ui of [<GoalsScreen key="tab" tab="measures" />, <MeasurePage key="page" id={id} />]) {
    asked = undefined
    const r = await render(<><Probe />{ui}</>)
    await waitFor(() => !!q('button[data-help-screen="measures"]'), 'the Help action')
    await click(q('button[data-help-screen="measures"]')!)
    await waitFor(() => asked === 'measures', 'the guide asked for')
    await r.unmount()
  }
})

it('a counted measure adds its activities: Takeaway spend £56, with a line per activity and day (activities 4.2)', async () => {
  const spend = await createMeasure({ title: 'Takeaway spend', unit: '£', kind: 'counted', format: 'number', places: 0, direction: 'down' })
  const takeaway = await createActivity({ title: 'Takeaway', unit: '', serving: 1 })
  await addEffect(takeaway, { kind: 'measure', id: spend }, 14)
  for (const date of ['2026-01-26', '2026-01-28', '2026-01-28', '2026-01-30']) await logActivity(takeaway, undefined, { date, today: '2026-02-01' })
  const r = await render(<MeasurePage id={spend} />)
  await waitFor(() => q('[data-measure-now]')?.textContent === '£56', 'the value')
  const line = q(`[data-activity-reading="${takeaway}"]`)!
  expect([...document.querySelectorAll('[data-activity-reading]')].map((x) => x.textContent)).toEqual(['Takeaway ×1 · +£14', 'Takeaway ×2 · +£28', 'Takeaway ×1 · +£14'])
  expect(line.closest('li')!.querySelector('button')).toBeNull()
  await r.unmount()
})

it('a note-only correction keeps a value another device changed meanwhile (PR #78 review)', async () => {
  const id = await createMeasure({ title: 'Squat 1RM', unit: 'kg', kind: 'read', format: 'number', places: 1, direction: 'up' })
  await recordReading(id, '2026-02-01', 90)
  const [entry] = await db.goalMetricEntries.toArray()
  const r = await render(<MeasurePage id={id} />)
  await waitFor(() => !!q('[data-measure-history]') && !!button('Edit', q('[data-measure-history]')!), 'the history')
  await click(button('Edit', q('[data-measure-history]')!))
  const edit = q('[data-measure-history]')!.querySelector('form')!
  // Another device corrects the value while this editor is open.
  await mutate('goal_metric_entry', entry.id, { value: 95 })
  await waitFor(() => q('[data-measure-now]')!.textContent === '95.0 kg', 'the synced value')
  await type(edit.querySelector<HTMLInputElement>('input[aria-label="Note (optional)"]')!, 'new belt')
  await click(button('Save', edit))
  await waitFor(async () => (await db.goalMetricEntries.get(entry.id))?.note === 'new belt', 'the note')
  expect((await db.goalMetricEntries.get(entry.id))?.value).toBe(95)
  await r.unmount()
})

it('offers a stat for an average and reads levels without creating manual entries', async () => {
  const stat = await createStat({ title: 'Focus', baseline: 70 }, Date.UTC(2026,0,31,12))
  const form = await render(<GoalForm goals={[]} stats={await db.stats.toArray()} today="2026-02-01" onClose={() => {}} />)
  await type(q<HTMLInputElement>('[data-goal-title]')!, 'Average focus')
  await choose('[data-goal-metric-kind]', 'average')
  expect(q('[data-goal-measure]')!.textContent).toContain('Focus')
  await choose('[data-goal-measure]', 'stat:' + stat)
  await type(q<HTMLInputElement>('[data-goal-metric-target]')!, '80')
  await click(q('[data-goal-save]')!)
  await waitFor(async () => (await db.goals.count()) === 1, 'saved')
  await form.unmount()
  const [g] = await db.goals.toArray()
  expect(g.metric_measure_id).toBe('stat:' + stat)
  expect(await db.measures.count()).toBe(0)
  await expect(logGoalMetric(g.id, '2026-02-01', 100)).rejects.toThrow()
  const page = await render(<GoalsScreen id={g.id} />)
  await waitFor(() => q('[data-goal-progress]')?.textContent === '70 / 80', 'daily stat average')
  await mutate('stat', stat, { baseline: 60 })
  await waitFor(() => q('[data-goal-progress]')?.textContent === '60 / 80', 'updated stat average')
  await mutate('stat', stat, { deleted_at: Date.now() })
  await waitFor(() => q('[data-goal-progress]')?.textContent === '– / 80', 'deleted stat')
  expect(await db.goalMetricEntries.count()).toBe(0)
  await page.unmount()
})

it('links a specific task and follows completion and reopening on the goal page', async () => {
  const id = await createGoal({ title: 'Release', start_date: '2026-01-01', target_date: null })
  await mutate('task', 'release', { title: 'Publish', created_at: 1 })
  const page = await render(<GoalsScreen id={id} />)
  await waitFor(() => !!q('[data-goal-link-open]'), 'Link…')
  await click(q('[data-goal-link-open]')!)
  await waitFor(() => !!q('[aria-label="Link type"]'), 'link controls')
  await choose('[aria-label="Link type"]', 'task')
  await waitFor(() => !!q('option[value="release"]'), 'task option')
  await choose('select[aria-label="Target"]', 'release')
  await click(button('Link'))
  await waitFor(async () => (await db.goalLinks.count()) === 1, 'linked')
  await mutate('task', 'release', { completed_at: Date.now() })
  await waitFor(() => q('[data-goal-progress]')?.textContent === '100%', 'completed')
  await mutate('task', 'release', { completed_at: null })
  await waitFor(() => q('[data-goal-progress]')?.textContent === '0%', 'reopened')
  await click(button('Remove'))
  await waitFor(async () => !!(await db.goalLinks.toArray())[0]?.deleted_at, 'removed')
  await page.unmount()
})

it('restores the saved measure when switching from a stat to Total', async () => {
  const id = await createMeasure({ title: 'Distance', unit: 'km', kind: 'counted', format: 'number', places: 1, direction: 'up' })
  const stat = await createStat({ title: 'Fitness' })
  const key = await createGoal({ title: 'Run', start_date: '2026-01-01', target_date: null, metric_kind: 'latest', metric_target: 80, metric_measure_id: id })
  const goal = (await db.goals.get(key))!
  const form = await render(<GoalForm goals={[goal]} goal={goal} measures={await db.measures.toArray()} stats={await db.stats.toArray()} today="2026-02-01" onClose={vi.fn()} />)
  await choose('[data-goal-measure]', 'stat:' + stat)
  await choose('[data-goal-metric-kind]', 'total')
  expect(q<HTMLSelectElement>('[data-goal-measure]')!.value).toBe(id)
  await form.unmount()
})

it('counts kept subtasks and offers individual occurrences instead of recurring series', async () => {
  const id = await createGoal({ title: 'Release', start_date: '2026-01-01', target_date: null })
  await mutate('task', 'parent', { title: 'Ship', created_at: 1, completed_at: Date.now() })
  await mutate('task', 'child', { title: 'Publish', parent_id: 'parent', created_at: 1 })
  await mutate('task', 'series', { title: 'Call', recurrence: 'every day', due: { date: '2026-02-01' }, created_at: 1 })
  await mutate('task', 'one', { title: 'One call', series_id: 'series', created_at: 1 })
  await setGoalLink(id, 'task', 'parent')
  await setGoalLink(id, 'task', 'child')
  const page = await render(<GoalsScreen id={id} />)
  await waitFor(() => q('[data-goal-progress]')?.textContent === '50%', 'kept subtask still open')
  await click(q('[data-goal-link-open]')!)
  await choose('[aria-label="Link type"]', 'task')
  await waitFor(() => !!q('option[value="one"]'), 'occurrence')
  expect(q('option[value="series"]')).toBeNull()
  await mutate('task', 'child', { completed_at: Date.now() })
  await waitFor(() => q('[data-goal-progress]')?.textContent === '100%', 'both done')
  await page.unmount()
})

it('ignores a task in a trashed project in another workspace', async () => {
  await db.workspaces.bulkPut(['personal', 'other'].map((id) => ({
    id, name: id, icon: '', color: '', default: id === 'personal', role: 'owner' as const, ownerId: 'u1',
  })))
  await mutate('project', 'away', { name: 'Away', workspace_id: 'other', created_at: 1 })
  await mutate('task', 'here', { title: 'Here', created_at: 1 })
  await mutate('task', 'there', { title: 'There', project_id: 'away', created_at: 1, completed_at: Date.now() })
  const id = await createGoal({ title: 'Both', start_date: '2026-01-01', target_date: null })
  await setGoalLink(id, 'task', 'here')
  await setGoalLink(id, 'task', 'there')
  const page = await render(<GoalsScreen id={id} />)
  await waitFor(() => q('[data-goal-progress]')?.textContent === '50%', 'both workspaces')
  await mutate('project', 'away', { deleted_at: Date.now() })
  await waitFor(() => q('[data-goal-progress]')?.textContent === '0%', 'trashed project omitted')
  await page.unmount()
})

it('Group by section lists the sections in order, empty ones too; Add section makes one (tracker-sections)', async () => {
  categoryOptions.measures.group.set('auto')
  const base = { unit: '', kind: 'read', format: 'number', places: 1, direction: 'up' }
  const weight = await createMeasure({ ...base, title: 'Weight' }, 1)
  const savings = await createMeasure({ ...base, title: 'Savings' }, 2)
  const r = await render(<GoalsScreen tab="measures" />)
  await waitFor(() => !!q(`[data-measure-row="${savings}"]`), 'the list')
  // No section yet: ungrouped until one is chosen.
  expect(document.querySelectorAll('[data-measures-list] section')).toHaveLength(0)
  await click(q('button[aria-label="More actions"]')!)
  await click(q('[data-menu-label="Group by section"]')!)
  const body = await createTrackerSection('measures', 'Body')
  await createTrackerSection('measures', 'Money')
  await setTrackerSection('measures', weight, body)
  const sections = () => [...document.querySelectorAll('[data-measures-list] section')].map((s) => s.getAttribute('aria-label'))
  await waitFor(() => sections().length === 3 && !!q('[data-measures-list] section[aria-label="Body"]')?.querySelector(`[data-measure-row="${weight}"]`), 'sections')
  expect(sections()).toEqual(['Body', 'Money', 'No section'])
  expect(q('[data-measures-list] section[aria-label="Body"]')!.querySelector(`[data-measure-row="${weight}"]`)).not.toBeNull()
  await click(q('[data-add-tracker-section]')!)
  await type(q<HTMLInputElement>('[data-tracker-section-name]')!, 'Mind')
  await key(q('[data-tracker-section-name]')!, 'Enter')
  await waitFor(() => sections().includes('Mind'), 'added')
  expect(sections()).toEqual(['Body', 'Money', 'Mind', 'No section'])
  await r.unmount()
})

it('grouped by section, a tab with no measure keeps Add section and its empty sections (tracker-sections)', async () => {
  categoryOptions.measures.group.set('section')
  const r = await render(<GoalsScreen tab="measures" />)
  await waitFor(() => !!q('[data-add-tracker-section]'), 'Add section on a fresh tab')
  await click(q('[data-add-tracker-section]')!)
  await type(q<HTMLInputElement>('[data-tracker-section-name]')!, 'Body')
  await key(q('[data-tracker-section-name]')!, 'Enter')
  await waitFor(() => !!q('[data-tracker-section] [data-tracker-section-name], [data-tracker-section]') && document.body.textContent!.includes('Body'), 'the empty section')
  await r.unmount()
  categoryOptions.measures.group.set('auto')
})

it("keeps a section another device set while the measure's form is open (PR 165 review)", async () => {
  const body = await createTrackerSection('measures', 'Body')
  const home = await createTrackerSection('measures', 'Home')
  const id = await createMeasure({ title: 'Weight', unit: 'kg', kind: 'read', format: 'number', places: 1, direction: 'down' })
  await setTrackerSection('measures', id, body)
  const close = vi.fn()
  const r = await render(<MeasureForm measure={await db.measures.get(id)} habits={[]} onClose={close} />)
  await setTrackerSection('measures', id, home)
  await r.rerender(<MeasureForm measure={await db.measures.get(id)} habits={[]} onClose={close} />)
  await click(q('[data-measure-save]')!)
  await waitFor(() => close.mock.calls.length === 1, 'saved')
  expect((await db.measures.get(id))!.tracker_section_id).toBe(home)
  await r.unmount()
})
