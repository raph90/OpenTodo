// A label's sublabels on its page (OpenSpec change nested-labels, design D3): every
// sublabel at any depth, depth first in sidebar order, each with the open tasks it
// shows. A task shows once on the page, in the section of its deepest label there
// (the first in sidebar order when two are as deep); a task with none of the
// sublabels stays among the label's own tasks.
import { useMemo } from 'react'
import { appendTo } from '../../lib/collections'
import { archivedIds, listed } from '../../lib/dayLists'
import { labelTree, type WorkspaceOf } from '../../lib/labels'
import { useLabelWorkspaceOf } from '../../lib/localData'
import type { SubLabelList } from '../../lib/listGroups'
import { compareByPosition } from '../../lib/ordering'
import { isOpenHabitRecord } from '../../lib/projectHabits'
import { flattenTree } from '../../lib/tree'
import type { Label, Project, Task } from '../../lib/types'

/** The page's sections, and the tasks they took from the label's own. */
export interface SubLabelPage extends SubLabelList {
  moved: ReadonlySet<string>
}

/**
 * The sections of the label `labelId`'s page, or undefined while it has no sublabel.
 * `keep` is the page's filters; `hidden` leaves out the habit records the page's own
 * list leaves out (a record whose habit is listed here as its row).
 */
export function subLabelSections(labelId: string, labels: readonly Label[], allTasks: readonly Task[], projects: readonly Project[],
  keep: ((task: Task) => boolean) | null, hidden: ((task: Task) => boolean) | null = null, wsOf?: WorkspaceOf): SubLabelPage | undefined {
  const node = labelTree(labels, wsOf).nodes.get(labelId)
  if (!node?.children.length) return undefined
  const order = flattenTree(node.children)
  // Each sublabel's depth and place in sidebar order: a task's section is its deepest label, the first one on a tie.
  const rank = new Map(order.map((n, i) => [n.id, { depth: n.depth, i }]))
  const archived = archivedIds(projects)
  const byLabel = new Map<string, Task[]>()
  const moved = new Set<string>()
  for (const task of allTasks) {
    if (task.completed_at || task.deleted_at || !listed(task, archived) || (keep && !keep(task)) || hidden?.(task)) continue
    let best: { id: string; depth: number; i: number } | null = null
    for (const id of task.labels) {
      const r = rank.get(id)
      if (r && (!best || r.depth > best.depth || (r.depth === best.depth && r.i < best.i))) best = { id, ...r }
    }
    if (!best) continue
    appendTo(byLabel, best.id, task)
    moved.add(task.id)
  }
  const sections = order.map((n) => ({ label: n.item, depth: n.depth - node.depth - 1, tasks: (byLabel.get(n.id) ?? []).sort(compareByPosition) }))
  return { sections, moved }
}

/** The page's sublabel sections, worked out again when the tasks, labels or filters change. */
export function useSubLabelList(labelId: string | null, labels: readonly Label[], allTasks: readonly Task[], projects: readonly Project[],
  keep: ((task: Task) => boolean) | null, hidden: ((task: Task) => boolean) | null): SubLabelPage | undefined {
  const wsOf = useLabelWorkspaceOf()
  return useMemo(() => (labelId ? subLabelSections(labelId, labels, allTasks, projects, keep, hidden, wsOf) : undefined), [labelId, labels, allTasks, projects, keep, hidden, wsOf])
}

/**
 * The habit records a label page's sections leave out, as its own list does (useOwnTasks): a
 * record whose habit carries the label or one of its sublabels, so the habit's row stands for it.
 */
export function useSectionRecords(labelId: string | null, labels: readonly Label[], taskMap: ReadonlyMap<string, Task>): ((task: Task) => boolean) | null {
  return useMemo(() => (labelId ? sectionRecords(labelId, labels, taskMap) : null), [labelId, labels, taskMap])
}

export function sectionRecords(labelId: string, labels: readonly Label[], taskMap: ReadonlyMap<string, Task>): ((task: Task) => boolean) | null {
  const node = labelTree(labels).nodes.get(labelId)
  if (!node?.children.length) return null
  const page = new Set(flattenTree([node]).map((n) => n.id))
  return (x) => !!x.series_id && isOpenHabitRecord(x, taskMap) && !!taskMap.get(x.series_id)?.labels.some((id) => page.has(id))
}

/**
 * A label page's sections after its own tasks, each task in its deepest label's section, and
 * its own tasks less the ones the sections took (nested-labels D3); null labelId off a label page.
 */
export function useSubLabelPage(labelId: string | null, habitRecords: boolean, labels: readonly Label[], allTasks: readonly Task[], projects: readonly Project[],
  keep: ((task: Task) => boolean) | null, taskMap: ReadonlyMap<string, Task>, own: Task[]): { tasks: Task[]; subLabelList: SubLabelPage | undefined } {
  const hidden = useSectionRecords(habitRecords ? labelId : null, labels, taskMap)
  const subLabelList = useSubLabelList(labelId, labels, allTasks, projects, keep, hidden)
  const tasks = useMemo(() => (subLabelList?.moved.size ? own.filter((x) => !subLabelList.moved.has(x.id)) : own), [own, subLabelList])
  return { tasks, subLabelList }
}

/**
 * A label board's cards (nested-labels D7): the page's own tasks and the open tasks of
 * every sublabel at any depth, each once, narrowed by the page's filters as the sections are.
 */
export function labelBoardTasks(labelId: string, labels: readonly Label[], allTasks: readonly Task[], projects: readonly Project[],
  own: readonly Task[], keep: ((task: Task) => boolean) | null, wsOf: WorkspaceOf): Task[] {
  const sections = subLabelSections(labelId, labels, allTasks, projects, keep, null, wsOf)?.sections ?? []
  const seen = new Set(own.map((x) => x.id))
  return [...own, ...sections.flatMap((s) => s.tasks).filter((x) => !seen.has(x.id))]
}
