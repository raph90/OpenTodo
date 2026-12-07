// Today as one day (OpenSpec change today-timeline): timed habits and calendar events
// placed among Today's tasks, and Up next over all three.
import { describe, expect, it } from 'vitest'
import { currentDateTime } from './dates'
import { eventEntries, habitEntries, placeDayEntries, upNext, type DayEntry } from './dayTimeline'
import { listGroups, type GroupInput, type ListGroup } from './listGroups'
import type { CalendarEvent, Task } from './types'
import type { EventBlock } from './calendar'

const TODAY = '2026-12-07'
let n = 0
function task(over: Partial<Task> = {}): Task {
  n++
  return {
    id: over.id ?? `t${n}`, title: over.title ?? `Task ${n}`, notes: '', project_id: null, section_id: null, parent_id: null, position: n,
    priority: 4, due: { date: TODAY }, deadline: null, start: null, labels: [], completed_at: null, deleted_at: null, created_at: n, updated_at: n,
    assignee_id: null, ...over,
  } as Task
}
const habit = (title: string, over: Partial<Task> = {}) => task({ title, habit: true, recurrence: 'every day', ...over } as Partial<Task>)
function block(id: string, start: string, end: string, summary = id): EventBlock {
  const m = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))
  return { id, start: m(start), end: m(end), event: { id, summary, subscriptionId: 's1', free: false } as CalendarEvent }
}
function groups(tasks: Task[], over: Partial<GroupInput> = {}): ListGroup[] {
  return listGroups({
    view: 'today', tasks, laterTasks: [], tree: null, today: TODAY, resolved: currentDateTime(), collapsed: new Set(), blocked: new Set(),
    taskMap: new Map(tasks.map((x) => [x.id, x])), projects: [], projectMap: new Map(), board: false, columns: [], buckets: null, sectionCount: 0,
    collapsedSections: [], logbook: null, ...over,
  })
}
const timeOf = (x: Task) => x.due?.time ?? null
/** A group's sequence: task titles and placed entries, in the order they are drawn. */
function sequence(g: ListGroup): string[] {
  const out: string[] = []
  const at = (before: string | null) => (g.entries ?? []).filter((e) => e.before === before).map((e) => `[${label(e.entry)}]`)
  for (const r of g.rows) { out.push(...at(r.task.id), r.task.title) }
  return [...out, ...at(null)]
}
const label = (e: DayEntry) => (e.kind === 'event' ? e.block.event.summary : e.task.title)
const shape = (gs: ListGroup[]) => gs.map((g) => [g.key, sequence(g)])

describe('habitEntries', () => {
  it('takes habits with a time or a part of the day; the rest stay in the strip', () => {
    const run = habit('Run', { due: { date: TODAY, time: '07:30' } })
    const read = habit('Read', { due: { date: TODAY }, evening: true })
    const water = habit('Drink water')
    const entries = habitEntries([run, read, water], new Set())
    expect(entries.map(label)).toEqual(['Run', 'Read'])
    expect(entries[0]).toMatchObject({ kind: 'habit', time: '07:30', part: null, kept: false })
    expect(entries[1]).toMatchObject({ kind: 'habit', time: null, part: 'evening' })
  })

  it('marks habits kept today', () => {
    const run = habit('Run', { due: { date: TODAY, time: '07:30' } })
    expect(habitEntries([run], new Set([run.id]))[0]).toMatchObject({ kept: true })
  })
})

describe('eventEntries', () => {
  it('turns timed events into entries with their start and end', () => {
    expect(eventEntries([block('e1', '14:00', '15:00', 'Dentist')])[0]).toMatchObject({ kind: 'event', key: 'event:e1', time: '14:00', end: '15:00' })
  })
})

describe('placeDayEntries', () => {
  const breakfast = task({ title: 'Breakfast', due: { date: TODAY, time: '08:30' } })
  const call = task({ title: 'Call', due: { date: TODAY, time: '16:00' } })
  const loose = task({ title: 'Loose' })
  const run = habit('Run', { due: { date: TODAY, time: '07:30' } })
  const read = habit('Read', { due: { date: TODAY }, evening: true })
  const entries = (): DayEntry[] => [...habitEntries([run, read], new Set()), ...eventEntries([block('dentist', '14:00', '15:00', 'Dentist'), block('drinks', '19:00', '20:00', 'Drinks')])]

  it('without day parts: timed entries among the timed tasks, before the untimed; an evening habit in This Evening', () => {
    const placed = placeDayEntries(groups([breakfast, call, loose]), entries(), { today: TODAY, parts: false, timeOf })
    expect(shape(placed)).toEqual([
      ['today', ['[Run]', 'Breakfast', '[Dentist]', 'Call', '[Drinks]', 'Loose']],
      ['evening', ['[Read]']],
    ])
  })

  it('with day parts: each entry in the part of its time or its own part, creating the groups it needs', () => {
    const placed = placeDayEntries(groups([breakfast, call, loose], { dayParts: true }), entries(), { today: TODAY, parts: true, timeOf })
    expect(shape(placed)).toEqual([
      ['today', ['Loose']],
      ['morning', ['[Run]', 'Breakfast']],
      ['afternoon', ['[Dentist]', 'Call']],
      ['evening', ['[Drinks]', '[Read]']],
    ])
    // A created group is a real part group: it takes drops like the others.
    expect(placed.find((g) => g.key === 'evening')).toMatchObject({ heading: 'This Evening', dropPart: 'evening' })
  })

  it('keeps Earlier first and Blocked last, and leaves their rows alone', () => {
    const late = task({ title: 'Late', due: { date: '2026-12-05' } })
    const stuck = task({ title: 'Stuck' })
    const placed = placeDayEntries(groups([late, breakfast, stuck], { blocked: new Set([stuck.id]) }), entries(), { today: TODAY, parts: false, timeOf })
    expect(placed.map((g) => g.key)).toEqual(['earlier', 'today', 'evening', 'blocked'])
    expect(placed[0].entries).toBeUndefined()
  })

  it('a day with entries and no tasks gets an unnamed Today group', () => {
    const placed = placeDayEntries(groups([]), eventEntries([block('dentist', '14:00', '15:00', 'Dentist')]), { today: TODAY, parts: false, timeOf })
    expect(placed).toMatchObject([{ key: 'today', heading: null }])
    expect(sequence(placed[0])).toEqual(['[Dentist]'])
  })

  it('changes nothing without entries', () => {
    const g = groups([breakfast, loose])
    expect(placeDayEntries(g, [], { today: TODAY, parts: false, timeOf })).toBe(g)
  })
})

describe('upNext', () => {
  const breakfast = task({ title: 'Breakfast', due: { date: TODAY, time: '08:30' } })
  const loose = task({ title: 'Loose' })
  const run = habit('Run', { due: { date: TODAY, time: '07:30' } })
  const dentist = eventEntries([block('dentist', '14:00', '15:00', 'Dentist')])

  it('is the next timed thing of any kind whose time has not passed', () => {
    const entries = [...habitEntries([run], new Set()), ...dentist]
    expect(upNext([breakfast, loose], entries, TODAY, '07:00')).toMatchObject({ kind: 'habit', time: '07:30' })
    expect(upNext([breakfast, loose], entries, TODAY, '08:00')).toMatchObject({ kind: 'task', time: '08:30' })
    expect(upNext([breakfast, loose], entries, TODAY, '09:00')).toMatchObject({ kind: 'event', time: '14:00' })
  })

  it('skips a habit kept today', () => {
    expect(upNext([], habitEntries([run], new Set([run.id])), TODAY, '07:00')).toBeNull()
  })

  it('falls back to the first untimed task once every time has passed', () => {
    expect(upNext([breakfast, loose], dentist, TODAY, '16:00')).toMatchObject({ kind: 'task', time: null, task: { title: 'Loose' } })
  })
})
