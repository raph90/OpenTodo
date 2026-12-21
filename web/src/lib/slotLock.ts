// Adding to a slot (a task, a habit instance, an activity scheduled into it) reads its task list, checks its capacity and writes the list with
// the new task in one batch: two at once would both read the same list and the second
// would drop the first's task (fork: plan-activities, PR #141 review). The step runs one at
// a time, across this device's tabs (Web Locks), or within the tab where they are missing.
import { resettable } from './moduleState'

let tail: Promise<unknown> = Promise.resolve()
resettable('slotLock', () => { tail = Promise.resolve() })

export function withSlotLock<T>(task: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  if (typeof locks?.request === 'function') return locks.request('opentodo-slot', task) as Promise<T>
  const run = tail.then(task, task)
  tail = run.catch(() => undefined)
  return run
}
