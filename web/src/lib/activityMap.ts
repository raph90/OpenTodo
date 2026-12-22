// The account's listed activities by id (fork: plan-activities), for quick add's `&name` and the
// planning list's Activities source. Its own module, so the lists that read the shared task snapshot
// do not load the activity rules, and sync code that reads localData does not either.
import { isListedActivity } from './activities'
import { useTasksOfEveryWorkspace } from './liveTasks'
import { perList } from './taskDelta'
import type { Task } from './types'

const NO_ACTIVITIES = new Map<string, Task>()
// Derived from the shared snapshot of every workspace's visible tasks, once per snapshot for every caller (no table scan of its own).
const activityMapOf = perList<ReadonlyMap<string, Task>>(
  (tasks) => new Map(tasks.filter(isListedActivity).map((a) => [a.id, a])),
  // A write that touches no activity, before or after, keeps the map (and its identity).
  (prev, changes) => (changes.some((c) => prev.has(c.id) || (c.after && isListedActivity(c.after))) ? null : prev),
)
/** Every listed activity by id, across workspaces: activities are the account's, not a workspace's. */
export function useActivityMap(): ReadonlyMap<string, Task> {
  const every = useTasksOfEveryWorkspace()
  return every ? activityMapOf(every) : NO_ACTIVITIES
}
