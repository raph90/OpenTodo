// A label's page with sublabels (OpenSpec change nested-labels, design D3): the label's
// own tasks, then a section per sublabel in sidebar order, nested, each task once.
import { describe, expect, it } from 'vitest'
import { currentDateTime } from './dates'
import { hasSubLabelTasks, labelPageCount, listGroups, subLabelFoldedKey, subLabelTrail, tasksForView, type GroupInput } from './listGroups'
import { sectionRecords, subLabelSections } from '../app/task-list/useSubLabelList'
import { isOpenHabitRecord } from './projectHabits'
import type { Label, Project, Task } from './types'

const TODAY = '2026-10-14'
let n = 0
function task(title: string, labels: string[], over: Partial<Task> = {}): Task {
  n++
  return {
    id: `t${n}`, title, notes: '', project_id: null, section_id: null, parent_id: null, position: n, priority: 4, due: null, deadline: null,
    start: null, labels, completed_at: null, deleted_at: null, created_at: n, updated_at: n, assignee_id: null, ...over,
  } as Task
}
const label = (id: string, parent: string | null, position: number): Label => ({ id, name: id, color: '#64748b', position, parent_id: parent, deleted_at: null, _clock: {} }) as unknown as Label

// Work > Meetings > 1:1s, Work > Reviews (Reviews first by position), and Home.
const labels = [label('Work', null, 1), label('Meetings', 'Work', 2), label('1:1s', 'Meetings', 1), label('Reviews', 'Work', 1), label('Home', null, 2)]

function page(tasks: Task[], over: Partial<GroupInput> = {}, projects: Project[] = []) {
  // As useListModel: the sections first, then the label's own tasks less the ones they took.
  const sections = subLabelSections('Work', labels, tasks, projects, null)
  const own = tasksForView({ view: 'label', id: 'Work' }, tasks, projects, TODAY).filter((x) => !sections?.moved.has(x.id))
  const input: GroupInput = {
    view: 'label', tasks: own, laterTasks: [], tree: null, today: TODAY, resolved: currentDateTime(), collapsed: new Set(), blocked: new Set(),
    taskMap: new Map(tasks.map((x) => [x.id, x])), projects, projectMap: new Map(projects.map((p) => [p.id, p])), board: false, columns: [], buckets: null,
    sectionCount: 0, collapsedSections: [], logbook: null, labels, display: { groupBy: 'none' } as GroupInput['display'],
    subLabelList: sections, ...over,
  }
  return listGroups(input)
}
const shape = (groups: ReturnType<typeof listGroups>) => groups.map((g) => [g.subLabel ?? g.key, g.depth ?? 0, g.rows.map((r) => r.task.title)])

describe('sublabel sections on a label page', () => {
  const tasks = [
    task('Plan the quarter', ['Work']),
    task('Agenda', ['Work', 'Meetings']),
    task('Book the room', ['Meetings']),
    task('Notes for Sam', ['1:1s']),
    task('Both siblings', ['Reviews', 'Meetings']),
    task('Review the doc', ['Reviews']),
    task('Garden', ['Home']),
    task('Done already', ['Meetings'], { completed_at: 5 }),
  ]

  it("lists the label's own tasks, then each sublabel in sidebar order, nested, each task once in its deepest label's section", () => {
    // Agenda carries Work and Meetings: it goes under Meetings. Both siblings ties at one depth: Reviews comes first in the sidebar.
    expect(shape(page([...tasks, task('Deep one', ['Meetings', '1:1s'])]))).toEqual([
      ['all', 0, ['Plan the quarter']],
      ['Reviews', 0, ['Both siblings', 'Review the doc']],
      ['Meetings', 0, ['Agenda', 'Book the room']],
      ['1:1s', 1, ['Notes for Sam', 'Deep one']],
    ])
  })

  it('a folded section hides its rows and the sections nested in it', () => {
    const groups = page(tasks, { collapsed: new Set([subLabelFoldedKey('Meetings')]) })
    expect(shape(groups)).toEqual([
      ['all', 0, ['Plan the quarter']],
      ['Reviews', 0, ['Both siblings', 'Review the doc']],
      ['Meetings', 0, []],
    ])
    // The count covers the nested sections, and the page's count doesn't change with the fold.
    expect(groups.find((g) => g.subLabel === 'Meetings')).toMatchObject({ folded: true, count: 3, openKey: subLabelFoldedKey('Meetings') })
    const rows = (gs: typeof groups) => gs.flatMap((g) => g.rows)
    const open = page(tasks)
    expect(labelPageCount(groups, rows(groups))).toBe(6)
    expect(labelPageCount(open, rows(open))).toBe(6)
  })

  it('counts matches even when the only matching task is in a folded descendant', () => {
    const matches = [task('Agenda', ['1:1s'])]
    expect(hasSubLabelTasks(page(matches))).toBe(true)
    expect(hasSubLabelTasks(page(matches, { collapsed: new Set([subLabelFoldedKey('Meetings')]) }))).toBe(true)
    expect(hasSubLabelTasks(page([]))).toBe(false)
  })

  it("a section's rows leave out the chip of the label its heading names", () => {
    const groups = page(tasks)
    expect(groups.find((g) => g.subLabel === 'Reviews')!.rows.map((r) => r.implied?.label)).toEqual(['Reviews', 'Reviews'])
    expect(groups[0].rows.every((r) => !r.implied?.label)).toBe(true)
  })

  it('keeps the page grouped by its own display options and finds the sections after it', () => {
    const groups = page(tasks, { display: { groupBy: 'priority' } as GroupInput['display'] })
    expect(groups[0].subLabel).toBeUndefined()
    expect(subLabelTrail(groups)?.map((g) => g.subLabel)).toEqual(['Reviews', 'Meetings', '1:1s'])
  })

  it('has no sections for a label without sublabels, and none on another page', () => {
    expect(subLabelSections('Home', labels, tasks, [], null)).toBeUndefined()
    expect(subLabelTrail(page(tasks, { view: 'project' }))).toBeNull()
  })

  it('leaves out a habit record when its habit is on the page, as the own list does', () => {
    const habit = task('Stand-up habit', ['Meetings'], { series_id: null, recurrence: 'FREQ=DAILY', habit: true } as Partial<Task>)
    const record = task('Stand-up, moved', ['Meetings'], { series_id: habit.id })
    const loose = task('Old series record', ['Meetings'], { series_id: 'gone' })
    // A record whose habit is off this page stays: nothing here stands for it.
    const elsewhere = task('Gym habit', ['Home'], { series_id: null, recurrence: 'FREQ=DAILY', habit: true } as Partial<Task>)
    const away = task('Gym, moved', ['Meetings'], { series_id: elsewhere.id })
    const all = [habit, record, loose, elsewhere, away]
    const hidden = sectionRecords('Work', labels, new Map(all.map((x) => [x.id, x])))
    expect(isOpenHabitRecord(record, new Map(all.map((x) => [x.id, x])))).toBe(true)
    const s = subLabelSections('Work', labels, all, [], null, hidden)!
    expect(s.sections.find((x) => x.label.id === 'Meetings')!.tasks.map((x) => x.title)).toEqual(['Stand-up habit', 'Old series record', 'Gym, moved'])
  })

  it('leaves out tasks of archived projects and tasks the page filters out', () => {
    const archived = { id: 'p', name: 'P', archived: true, deleted_at: null, position: 1 } as Project
    const more = [...tasks, task('In an archived project', ['Reviews'], { project_id: 'p' }), task('Long one', ['Reviews'], { estimate_minutes: 90 })]
    const keep = (x: Task) => !x.estimate_minutes
    const s = subLabelSections('Work', labels, more, [archived], keep)!
    expect(s.sections.find((x) => x.label.id === 'Reviews')!.tasks.map((x) => x.title)).toEqual(['Both siblings', 'Review the doc'])
  })
})
