// @vitest-environment happy-dom
// A completion draws its own row only (OpenSpec change list-rendering-at-scale, design
// D7): a departure that starts wakes that task's rows, not the list, and a list that
// draws ghosts finds a departing row's place in the lists it last drew.
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '../ui/test-utils'
import type { ListGroup } from '../lib/listGroups'
import { useListMotion } from './task-list/ListGroups'
import { cancelDeparture, departures$, ghostMemory, isGhost, markCompleted, resetDepartures, useDeparture, withGhosts } from './motion'

afterEach(() => { resetDepartures(); vi.useRealTimers() })

describe('departure subscriptions', () => {
  it('a departure that starts or ends draws its own task only', async () => {
    vi.useFakeTimers()
    const renders = { a: 0, b: 0 }
    const seen: Record<string, unknown> = {}
    function Row({ id }: { id: 'a' | 'b' }) {
      renders[id]++
      seen[id] = useDeparture(id)
      return null
    }
    await render(<><Row id="a" /><Row id="b" /></>)
    const before = { ...renders }
    await act(async () => markCompleted('a'))
    expect(seen.a).toBe('leave')
    expect(renders.a).toBe(before.a + 1)
    expect(renders.b).toBe(before.b)
    // The moment ends: the row is plain again.
    await act(async () => { vi.advanceTimersByTime(2000) })
    expect(seen.a).toBeUndefined()
    expect(renders.b).toBe(before.b)
  })

  it('a done row holds 800 ms longer than the moment before it leaves (completion-hold, completion-hold-longer)', async () => {
    vi.useFakeTimers()
    let state: unknown
    function Row() { state = useDeparture('h'); return null }
    await render(<Row />)
    await act(async () => markCompleted('h'))
    await act(async () => { vi.advanceTimersByTime(1150) })
    expect(state).toBe('leave')
    await act(async () => { vi.advanceTimersByTime(60) })
    expect(state).toBeUndefined()
    vi.useRealTimers()
  })

  it('Undo during the moment restores the row', async () => {
    let state: unknown
    function Row() { state = useDeparture('a'); return null }
    await render(<Row />)
    await act(async () => markCompleted('a'))
    await act(async () => cancelDeparture('a'))
    expect(state).toBe('restored')
  })
})

describe('one list redraw per completion (incremental-list-updates D4)', () => {
  it('a list that draws ghosts does not draw again when a departure ends', async () => {
    vi.useFakeTimers()
    let renders = 0
    const groups: ListGroup[] = [{ key: 'all', heading: null, rows: [] }]
    function List() {
      renders++
      useListMotion(groups, [])
      return null
    }
    await render(<List />)
    const before = renders
    await act(async () => markCompleted('a'))
    await act(async () => { vi.advanceTimersByTime(2000) })
    expect(departures$().size).toBe(0)
    expect(renders).toBe(before)
  })
})

describe('a group whose last row departs (completion-hold)', () => {
  it('stays at its place with the ghost until the departure ends, then goes', async () => {
    const row = (id: string) => ({ task: { id, title: id } }) as unknown as ListGroup['rows'][number]
    const earlier: ListGroup = { key: 'earlier', heading: 'Earlier', rows: [row('w')] }
    const today: ListGroup = { key: 'today', heading: 'Today', rows: [row('t')] }
    let shown: ListGroup[] = []
    function List({ groups }: { groups: ListGroup[] }) {
      shown = useListMotion(groups, []).groups
      return null
    }
    const keys = () => shown.map((g) => `${g.key}:${g.rows.map((r) => (isGhost(r.task) ? `(${r.task.id})` : r.task.id)).join(',')}`)
    const r = await render(<List groups={[earlier, today]} />)
    expect(keys()).toEqual(['earlier:w', 'today:t'])
    await act(async () => markCompleted('w'))
    // The data loses Earlier at once; the screen keeps it, with w departing.
    await r.rerender(<List groups={[today]} />)
    expect(keys()).toEqual(['earlier:(w)', 'today:t'])
    // When the hold ends the kept group goes by itself: the data does not change then.
    await waitFor(() => keys().join() === 'today:t', 'Earlier gone after the hold')
    await r.unmount()
  })

  it('a row moved to Done shows there once the hold ends, though its old group keeps other rows', async () => {
    const row = (id: string) => ({ task: { id, title: id } }) as unknown as ListGroup['rows'][number]
    let shown: ListGroup[] = []
    function List({ groups }: { groups: ListGroup[] }) {
      shown = useListMotion(groups, []).groups
      return null
    }
    const keys = () => shown.map((g) => `${g.key}:${g.rows.map((r) => (isGhost(r.task) ? `(${r.task.id})` : r.task.id)).join(',')}`)
    const r = await render(<List groups={[{ key: 'today', heading: 'Today', rows: [row('x'), row('y')] }, { key: 'done', heading: 'Done', rows: [] }]} />)
    await act(async () => markCompleted('x'))
    await r.rerender(<List groups={[{ key: 'today', heading: 'Today', rows: [row('y')] }, { key: 'done', heading: 'Done', rows: [row('x')] }]} />)
    expect(keys()).toEqual(['today:(x),y', 'done:'])
    await waitFor(() => keys().join() === 'today:y,done:x', 'x in Done after the hold')
    await r.unmount()
  })

  it('an ordinary completion, its group staying, draws the list no more when its hold ends', async () => {
    const row = (id: string) => ({ task: { id, title: id } }) as unknown as ListGroup['rows'][number]
    let draws = 0
    function List({ groups }: { groups: ListGroup[] }) {
      useListMotion(groups, [])
      draws++
      return null
    }
    const r = await render(<List groups={[{ key: 'inbox', heading: '', rows: [row('x'), row('y')] }]} />)
    await act(async () => markCompleted('x'))
    await r.rerender(<List groups={[{ key: 'inbox', heading: '', rows: [row('y')] }]} />)
    const after = draws
    await act(async () => resetDepartures())
    expect(draws).toBe(after)
    await r.unmount()
  })

  it('a list opened during a hold starts with nothing held from the last one', async () => {
    const row = (id: string) => ({ task: { id, title: id } }) as unknown as ListGroup['rows'][number]
    let shown: ListGroup[] = []
    function List({ groups, list }: { groups: ListGroup[]; list: string }) {
      shown = useListMotion(groups, [], list).groups
      return null
    }
    const keys = () => shown.map((g) => `${g.key}:${g.rows.map((r) => (isGhost(r.task) ? `(${r.task.id})` : r.task.id)).join(',')}`)
    const r = await render(<List list="today:" groups={[{ key: 'earlier', heading: 'Earlier', rows: [row('w')] }, { key: 'today', heading: 'Today', rows: [row('t')] }]} />)
    await act(async () => markCompleted('w'))
    await r.rerender(<List list="today:" groups={[{ key: 'today', heading: 'Today', rows: [row('t')] }]} />)
    expect(keys()).toEqual(['earlier:(w)', 'today:t'])
    // Inbox opens while w still departs: neither Earlier nor w comes along.
    await r.rerender(<List list="inbox:" groups={[{ key: 'inbox', heading: '', rows: [row('i')] }]} />)
    expect(keys()).toEqual(['inbox:i'])
    await r.unmount()
  })

  it('a row moving into a group while its own row moves out is drawn, not dropped for the equal count', async () => {
    const row = (id: string) => ({ task: { id, title: id } }) as unknown as ListGroup['rows'][number]
    let shown: ListGroup[] = []
    function List({ groups }: { groups: ListGroup[] }) {
      shown = useListMotion(groups, []).groups
      return null
    }
    const keys = () => shown.map((g) => `${g.key}:${g.rows.map((r) => (isGhost(r.task) ? `(${r.task.id})` : r.task.id)).join(',')}`)
    const r = await render(<List groups={[{ key: 'd1', heading: 'Mon', rows: [row('a')] }, { key: 'd2', heading: 'Tue', rows: [row('b')] }, { key: 'd3', heading: 'Wed', rows: [] }]} />)
    // Two repeating tasks completed: a moves on to Tuesday, b to Wednesday.
    await act(async () => { markCompleted('a'); markCompleted('b') })
    await r.rerender(<List groups={[{ key: 'd2', heading: 'Tue', rows: [row('a')] }, { key: 'd3', heading: 'Wed', rows: [row('b')] }]} />)
    // Each holds its old place; neither shows twice.
    expect(keys()).toEqual(['d1:(a)', 'd2:(b)', 'd3:'])
    await r.unmount()
  })
})

describe('withGhosts', () => {
  const lists = (...xs: string[][]) => xs.map((items, i) => ({ key: `g${i}`, items: items.map((id) => ({ id })) }))
  const ids = (m: Map<string, { id: string }[]>) => [...m.values()].map((l) => l.map((x) => (isGhost(x) ? `(${x.id})` : x.id)))
  const run = (m: ReturnType<typeof ghostMemory<{ id: string }>>, ls: ReturnType<typeof lists>, live: Map<string, 'leave' | 'restored'>, holdMoves = true) =>
    withGhosts(ls, (x) => x.id, (x) => ({ ...x }), live, m, holdMoves)

  it('puts a row that left back at its place in the lists last drawn, though the list never drew while it departed', () => {
    const m = ghostMemory<{ id: string }>()
    expect(ids(run(m, lists(['a', 'b', 'c'], ['d']), new Map()))).toEqual([['a', 'b', 'c'], ['d']])
    // b and then c complete; the list draws next when both have left its data.
    const live = new Map([['b', 'leave'], ['c', 'leave']] as const)
    expect(ids(run(m, lists(['a'], ['d']), live))).toEqual([['a', '(b)', '(c)'], ['d']])
    // Still in place on the next draw; gone once the departures end.
    expect(ids(run(m, lists(['a'], ['d']), live))).toEqual([['a', '(b)', '(c)'], ['d']])
    expect(ids(run(m, lists(['a'], ['d']), new Map()))).toEqual([['a'], ['d']])
  })

  it('a row that leaves after another row left keeps its place below that ghost', () => {
    const m = ghostMemory<{ id: string }>()
    run(m, lists(['a', 'b', 'c']), new Map())
    run(m, lists(['a', 'c']), new Map([['b', 'leave']]))
    expect(ids(run(m, lists(['a']), new Map([['b', 'leave'], ['c', 'leave']])))).toEqual([['a', '(b)', '(c)']])
  })

  it('a row that moves to another list (Today\'s done section) holds its old place first, and shows in the new one only once it has left', () => {
    const m = ghostMemory<{ id: string }>()
    run(m, lists(['a', 'b', 'c'], ['x']), new Map())
    const live = new Map([['b', 'leave']] as const)
    // b is done: the data has it in the done list at once, the screen keeps it where it was.
    expect(ids(run(m, lists(['a', 'c'], ['x', 'b']), live))).toEqual([['a', '(b)', 'c'], ['x']])
    expect(ids(run(m, lists(['a', 'c'], ['x', 'b']), live))).toEqual([['a', '(b)', 'c'], ['x']])
    expect(ids(run(m, lists(['a', 'c'], ['x', 'b']), new Map()))).toEqual([['a', 'c'], ['x', 'b']])
    // Undo during the hold: back in its own list, no ghost.
    run(m, lists(['a', 'b', 'c'], ['x']), new Map())
    run(m, lists(['a', 'c'], ['x', 'b']), live)
    expect(ids(run(m, lists(['a', 'b', 'c'], ['x']), new Map([['b', 'restored']])))).toEqual([['a', 'b', 'c'], ['x']])
  })

  it('a row that comes back (Undo) is no ghost, and lists without ghosts are the same arrays', () => {
    const m = ghostMemory<{ id: string }>()
    const first = lists(['a', 'b'])
    run(m, first, new Map())
    expect(ids(run(m, lists(['a']), new Map([['b', 'leave']])))).toEqual([['a', '(b)']])
    const back = lists(['a', 'b'])
    const out = run(m, back, new Map([['b', 'restored']]))
    expect(ids(out)).toEqual([['a', 'b']])
    expect(out.get('g0')).toBe(back[0].items)
    expect(departures$().size).toBe(0)
  })
})
