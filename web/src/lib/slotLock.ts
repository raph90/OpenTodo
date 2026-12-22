// Adding to a slot (a task, a habit instance, an activity scheduled into it) reads its task list, checks its capacity and writes the list with
// the new task in one batch: two at once would both read the same list and the second
// would drop the first's task (fork: plan-activities, PR #141 review). The step runs one at
// a time, across this device's tabs (Web Locks), or within the tab where they are missing.
import { db } from './db'
import { HLC_META, hlcSeed } from './hlc'
import { resettable } from './moduleState'

let tail: Promise<unknown> = Promise.resolve()
resettable('slotLock', () => { tail = Promise.resolve() })

export function withSlotLock<T>(task: () => Promise<T>): Promise<T> {
  // Another tab may have written the slot with a later clock: take up the newest stamp this
  // device wrote before reading, so this write is stamped after it (as tallyLock).
  const fn = async () => {
    const stamp = (await db.meta.get(HLC_META))?.value
    if (typeof stamp === 'number') hlcSeed(stamp)
    return task()
  }
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  if (typeof locks?.request === 'function') return locks.request('opentodo-slot', fn) as Promise<T>
  const run = tail.then(fn, fn)
  tail = run.catch(() => undefined)
  return run
}
