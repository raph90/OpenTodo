import { describe, expect, it } from 'vitest'
import { linkCandidates, type LinkPickerInput } from './linkPicker'
import type { Goal, Measure, Note, Person, Project, Stat, Task } from './types'

// The `[[` picker's goals, stats, measures and activities (OpenSpec change note-links-goals).
const task = (id: string, title: string, extra: Partial<Task> = {}) => ({ id, title, project_id: null, parent_id: null, deleted_at: null, completed_at: null, ...extra }) as unknown as Task
const plan = <T,>(id: string, title: string, extra: Partial<T> = {}) => ({ id, title, deleted_at: null, ...extra }) as unknown as T

const base: LinkPickerInput = {
  tasks: [task('t1', 'Run errands'), task('a1', 'Run in the park', { habit: true, habit_activity: true } as Partial<Task>)],
  projects: [{ id: 'p1', name: 'Running club', deleted_at: null, archived: false } as unknown as Project],
  notes: [], people: [],
  scope: null,
  self: 'note:n0',
  untitled: 'Untitled note',
  plans: {
    goals: [plan<Goal>('g1', 'Run a half marathon'), plan<Goal>('g2', 'Run gone', { deleted_at: 1 } as Partial<Goal>)],
    stats: [plan<Stat>('s1', 'Running fitness')],
    measures: [plan<Measure>('m1', 'Running distance')],
  },
  goals: true,
  activities: true,
}
const kinds = (input: LinkPickerInput) => linkCandidates('run', input).map((c) => `${c.kind}:${c.id}`)

it('offers goals, stats, measures and activities, grouped after projects; an activity once', () => {
  expect(kinds(base)).toEqual(['task:t1', 'project:p1', 'goal:g1', 'stat:s1', 'measure:m1', 'activity:a1'])
})

it('offers goals, stats and measures only with Goals on, activities as activities only with Habits on', () => {
  expect(kinds({ ...base, goals: false })).toEqual(['task:t1', 'project:p1', 'activity:a1'])
  expect(kinds({ ...base, activities: false })).toEqual(['task:a1', 'task:t1', 'project:p1', 'goal:g1', 'stat:s1', 'measure:m1'])
})

it('offers none of them in a shared project\'s note', () => {
  expect(kinds({ ...base, scope: 'p1', tasks: [] })).toEqual(['project:p1'])
})

// People in the `[[` picker (OpenSpec change people-in-notes): name, nickname, order and scope.
const person = (id: string, name: string, nickname = '') => ({ id, name, nickname, created_at: 1 }) as Person
const input = (over: Partial<LinkPickerInput> = {}): LinkPickerInput => ({
  tasks: [{ id: 't', title: 'Call Ada', project_id: null } as Task], projects: [], notes: [{ id: 'n', title: 'Ada and the garden', project_id: null } as Note],
  people: [person('ada', 'Ada Rossi'), person('marta', 'Margherita Conti', 'Marta')], scope: null, self: '', untitled: 'Untitled note', ...over,
})
const found = (q: string, over?: Partial<LinkPickerInput>) => linkCandidates(q, input(over)).map((c) => `${c.kind}:${c.id}`)

describe('people in the link picker', () => {
  it('come after notes, tasks and projects', () => expect(found('ada')).toEqual(['note:n', 'task:t', 'person:ada']))
  it('are found by nickname, which is shown beside the name', () => {
    expect(linkCandidates('marta', input())).toEqual([{ kind: 'person', id: 'marta', title: 'Margherita Conti', secondary: 'Marta', done: false }])
    expect(found('marta conti')).toEqual(['person:marta'])
  })
  it('are never offered in a note of a shared project', () => expect(found('ada', { scope: 'shared' })).toEqual([]))
})
