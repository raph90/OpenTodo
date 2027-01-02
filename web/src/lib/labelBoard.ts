// A label's board (OpenSpec change nested-labels, design D7): "No sublabel", then one
// column per direct sublabel in sidebar order. A task sits in the first column whose
// subtree holds one of its labels; a drop swaps the old column's labels for the new one's.
import { labelTree, type WorkspaceOf } from './labels'
import type { ListColumn } from './listGroups'
import { flattenTree } from './tree'
import type { Label, Task } from './types'
import { compareManual } from './viewOrder'

/** The key prefix of a label board's columns; alone, it is "No sublabel". */
export const LABEL_COLUMN = 'sublabel:'
export const labelColumnKey = (id: string | null) => `${LABEL_COLUMN}${id ?? ''}`
export const isLabelColumn = (key: string | null | undefined): key is string => !!key && key.startsWith(LABEL_COLUMN)

/** The direct sublabels of a label in sidebar order, each with the ids of its subtree (itself included). */
export interface LabelBoardShape {
  labelId: string
  children: { label: Label; subtree: ReadonlySet<string> }[]
}

/** The board's shape, or null for a label without sublabels. */
export function labelBoardShape(labelId: string, labels: readonly Label[], wsOf?: WorkspaceOf): LabelBoardShape | null {
  const node = labelTree(labels, wsOf).nodes.get(labelId)
  if (!node?.children.length) return null
  return { labelId, children: node.children.map((c) => ({ label: c.item, subtree: new Set(flattenTree([c]).map((n) => n.id)) })) }
}

/** Where a task sits: its column's key and the labels of that column's subtree it carries (none for "No sublabel"); null when off the board. */
export function placeOnLabelBoard(task: Pick<Task, 'labels'>, shape: LabelBoardShape): { key: string; carried: string[] } | null {
  for (const c of shape.children) {
    const carried = task.labels.filter((id) => c.subtree.has(id))
    if (carried.length) return { key: labelColumnKey(c.label.id), carried }
  }
  return task.labels.includes(shape.labelId) ? { key: LABEL_COLUMN, carried: [] } : null
}

/** The board's columns for `tasks` (each once), the cards in the label's manual order; null without sublabels. */
export function labelBoardColumns(shape: LabelBoardShape | null, tasks: readonly Task[], rank: ReadonlyMap<string, number>): ListColumn[] | null {
  if (!shape) return null
  const cols: ListColumn[] = [
    { key: LABEL_COLUMN, section: null, cards: [], sublabel: null },
    ...shape.children.map((c) => ({ key: labelColumnKey(c.label.id), section: null, cards: [] as Task[], sublabel: c.label })),
  ]
  const byKey = new Map(cols.map((c) => [c.key, c]))
  const seen = new Set<string>()
  for (const task of tasks) {
    if (seen.has(task.id)) continue
    seen.add(task.id)
    const at = placeOnLabelBoard(task, shape)
    if (at) byKey.get(at.key)!.cards.push(task)
  }
  const order = compareManual(rank)
  for (const c of cols) c.cards.sort(order)
  return cols
}

/**
 * The task's labels after a move to the column `toKey`: the labels of its old column's
 * subtree leave, the new column's sublabel joins, or for "No sublabel" the label itself
 * when missing. Every other label stays. Null when nothing changes or the column is unknown.
 */
export function labelsAfterColumnMove(task: Pick<Task, 'labels'>, shape: LabelBoardShape, toKey: string): string[] | null {
  if (!isLabelColumn(toKey)) return null
  const from = placeOnLabelBoard(task, shape)
  if (!from || from.key === toKey) return null
  const to = toKey.slice(LABEL_COLUMN.length)
  if (to && !shape.children.some((c) => c.label.id === to)) return null
  const leaving = new Set(from.carried)
  const next = task.labels.filter((id) => !leaving.has(id))
  const joining = to || shape.labelId
  if (!next.includes(joining)) next.push(joining)
  return next
}
