// A label's sublabels on its page (OpenSpec change nested-labels, design D3): every
// sublabel at any depth, depth first in sidebar order, each with the open tasks it
// shows. A task shows once on the page: under the label's own tasks when it is one of
// them, else under the first section whose label it carries.
import { useMemo } from 'react'
import { appendTo } from '../../lib/collections'
import { archivedIds, listed } from '../../lib/dayLists'
import { labelTree } from '../../lib/labels'
import type { SubLabelList } from '../../lib/listGroups'
import { compareByPosition } from '../../lib/ordering'
import { flattenTree } from '../../lib/tree'
import type { Label, Project, Task } from '../../lib/types'

/**
 * The sections of the label `labelId`'s page, or undefined while it has no sublabel.
 * `own` are the tasks the page lists as the label's own; `keep` is the page's filters.
 */
export function subLabelSections(labelId: string, labels: readonly Label[], allTasks: readonly Task[], projects: readonly Project[],
  own: readonly Task[], keep: ((task: Task) => boolean) | null): SubLabelList | undefined {
  const node = labelTree(labels).nodes.get(labelId)
  if (!node?.children.length) return undefined
  const order = flattenTree(node.children)
  const ids = new Set(order.map((n) => n.id))
  // Each sublabel's open tasks, as the label's own page lists them (tasks of archived projects left out).
  const archived = archivedIds(projects)
  const byLabel = new Map<string, Task[]>()
  for (const task of allTasks) {
    if (task.completed_at || task.deleted_at || !listed(task, archived) || (keep && !keep(task))) continue
    for (const id of task.labels) if (ids.has(id)) appendTo(byLabel, id, task)
  }
  const seen = new Set(own.map((task) => task.id))
  const sections = order.map((n) => {
    const tasks = (byLabel.get(n.id) ?? []).filter((task) => !seen.has(task.id)).sort(compareByPosition)
    for (const task of tasks) seen.add(task.id)
    return { label: n.item, depth: n.depth - node.depth - 1, tasks }
  })
  return { sections }
}

/** The page's sublabel sections, worked out again when the tasks, labels or filters change. */
export function useSubLabelList(labelId: string | null, labels: readonly Label[], allTasks: readonly Task[], projects: readonly Project[],
  own: readonly Task[], keep: ((task: Task) => boolean) | null): SubLabelList | undefined {
  return useMemo(() => (labelId ? subLabelSections(labelId, labels, allTasks, projects, own, keep) : undefined), [labelId, labels, allTasks, projects, own, keep])
}

/**
 * A label board's cards (nested-labels D7): the page's own tasks and the open tasks of
 * every sublabel at any depth, each once, narrowed by the page's filters as the sections are.
 */
export function labelBoardTasks(labelId: string, labels: readonly Label[], allTasks: readonly Task[], projects: readonly Project[],
  own: readonly Task[], keep: ((task: Task) => boolean) | null): Task[] {
  const sections = subLabelSections(labelId, labels, allTasks, projects, own, keep)?.sections ?? []
  return [...own, ...sections.flatMap((s) => s.tasks)]
}
