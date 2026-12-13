// A goal's description (OpenSpec change goal-description) follows the same rules
// as a project's note: a mergeable document with its Markdown projection, folded
// and merged by the same data-layer code. Simulated devices exchange ops through
// an in-memory server, as projectNotes.test.ts does.
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { applyOps, foldNote, getDeviceId, mutate, resetDeviceId } from './ops'
import { createGoal } from './goalActions'
import { activeBody, decodeDoc, encodeDoc, newDoc, projectDoc, toModel, updateBody, type RNode } from './richtext'
import { wins } from './hlc'
import type { Goal, Op } from './types'

class Server {
  log: (Op & { seq: number })[] = []
  sync(device: string, cursor: number, ops: Op[]) {
    for (const op of ops) if (!this.log.some((o) => o.id === op.id)) this.log.push({ ...op, seq: this.log.length + 1 })
    return { ops: this.log.filter((o) => o.seq > cursor && o.device !== device), cursor: this.log.length }
  }
  field(entityId: string, field: string): unknown {
    let best: Op | undefined
    for (const o of this.log) if (o.entityId === entityId && o.field === field && wins(o.ts, o.device, best)) best = o
    return best?.value
  }
  rest(entityId: string, field: string, value: unknown, ts: number) {
    this.log.push({ id: crypto.randomUUID(), entity: 'goal', entityId, field, value, ts, device: 'server', seq: this.log.length + 1 })
  }
}

interface Device { name: string; cursor: number }
let run = 0
let server: Server
const device = (name: string): Device => ({ name: `gn-${name}-${run}`, cursor: 0 })

async function on<T>(dev: Device, fn: () => Promise<T>): Promise<T> {
  useDatabase(dev.name)
  resetDeviceId()
  await getDeviceId()
  return fn()
}

async function sync(dev: Device): Promise<number> {
  return on(dev, async () => {
    const id = await getDeviceId()
    let sent = 0
    for (let round = 0; round < 10; round++) {
      const out = await db.outbox.orderBy('local').toArray()
      const res = server.sync(id, dev.cursor, out.map(({ local: _l, ...op }) => op))
      sent += out.length
      await db.outbox.bulkDelete(out.map((o) => o.local as number))
      await applyOps(res.ops)
      dev.cursor = res.cursor
      if ((await db.outbox.count()) === 0) break
    }
    return sent
  })
}

async function settle(list: Device[]) {
  for (let round = 1; round <= 10; round++) {
    let sent = 0
    for (const d of list) sent += await sync(d)
    if (sent === 0) return
  }
  throw new Error('devices did not settle')
}

const para = (text: string): RNode => ({ type: 'paragraph', attrs: {}, runs: [{ text, marks: {} }] })
const read = (dev: Device, id: string) => on(dev, async () => (await db.goals.get(id)) as Goal)
const newGoal = () => createGoal({ title: 'Sleep', start_date: null, target_date: null })

async function editNote(dev: Device, id: string, change: (nodes: RNode[]) => RNode[]) {
  await on(dev, async () => {
    const g = (await db.goals.get(id)) as Goal
    const doc = decodeDoc(g.notes_doc ?? '') ?? newDoc()
    const body = activeBody(doc)
    doc.transact(() => updateBody(body, change(toModel(body))))
    await mutate('goal', id, { notes_doc: encodeDoc(doc) })
  })
}

beforeEach(() => {
  run++
  server = new Server()
})

describe('goal description: data layer (goal-description 2.1)', () => {
  it('a new goal reads back with an empty description', async () => {
    const a = device('a')
    const id = await on(a, newGoal)
    const g = await read(a, id)
    expect(g.description ?? '').toBe('')
    expect(g.notes_doc ?? '').toBe('')
  })

  it('a document write carries its Markdown projection in the same batch', async () => {
    const a = device('a')
    const id = await on(a, newGoal)
    await editNote(a, id, () => [para('Why: sleep first.')])
    const ops = (await on(a, () => db.outbox.toArray())).filter((o) => o.entityId === id)
    const doc = ops.find((o) => o.field === 'notes_doc')!
    const desc = ops.find((o) => o.field === 'description')!
    expect(desc.value).toBe('Why: sleep first.')
    expect(doc.ts).toBe(desc.ts)
  })

  it('two devices editing offline merge and converge', async () => {
    const a = device('a')
    const b = device('b')
    const id = await on(a, newGoal)
    await editNote(a, id, () => [para('Intro.')])
    await settle([a, b])
    await editNote(a, id, (nodes) => [para('Top from A.'), ...nodes])
    await editNote(b, id, (nodes) => [...nodes, para('Bottom from B.')])
    await settle([a, b])
    const ga = await read(a, id)
    const gb = await read(b, id)
    expect(ga.description).toBe(gb.description)
    expect(ga.description).toContain('Top from A.')
    expect(ga.description).toContain('Bottom from B.')
  })

  it('a newer plain-text description (REST) is folded into the document', async () => {
    const a = device('a')
    const id = await on(a, newGoal)
    await editNote(a, id, () => [para('Old.')])
    await settle([a])
    server.rest(id, 'description', 'From the API.', Date.now() + 60_000)
    await settle([a])
    await on(a, () => foldNote('goal', id))
    await settle([a])
    const g = await read(a, id)
    expect(projectDoc(g.notes_doc!)).toBe('From the API.')
    expect(g.description).toBe('From the API.')
  })
})
