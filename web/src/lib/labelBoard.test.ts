// A label's board (OpenSpec change nested-labels, design D7): the columns, where each
// card sits and the labels a drop on another column leaves the task with.
import { describe, expect, it } from 'vitest'
import { LABEL_COLUMN, labelBoardColumns, labelBoardShape, labelColumnKey, labelsAfterColumnMove, placeOnLabelBoard } from './labelBoard'
import type { Label, Task } from './types'

let n = 0
function task(title: string, labels: string[]): Task {
  n++
  return { id: title, title, project_id: null, parent_id: null, position: n, labels, created_at: n, completed_at: null, deleted_at: null } as unknown as Task
}
const label = (id: string, parent: string | null, position: number): Label => ({ id, name: id, color: '#64748b', position, parent_id: parent, deleted_at: null, _clock: {} }) as unknown as Label

// Work > Reviews, Meetings > 1:1s (Reviews first by position), and Home.
const labels = [label('Work', null, 1), label('Meetings', 'Work', 2), label('1:1s', 'Meetings', 1), label('Reviews', 'Work', 1), label('Home', null, 2)]
const shape = labelBoardShape('Work', labels)!
const cards = (tasks: Task[], rank = new Map<string, number>()) => labelBoardColumns(shape, tasks, rank)!.map((c) => [c.key, c.cards.map((x) => x.title)])

describe('label board columns', () => {
  it('has no board without sublabels', () => {
    expect(labelBoardShape('Home', labels)).toBeNull()
    expect(labelBoardShape('1:1s', labels)).toBeNull()
    expect(labelBoardColumns(null, [], new Map())).toBeNull()
  })

  it('ignores a foreign column and its tasks even with a synced parent pointer', () => {
    const mixed = labels.map((l) => l.id === 'Meetings' ? { ...l, workspace_id: 'other' } : l)
    const board = labelBoardShape('Work', mixed, (id) => id ?? 'default')!
    expect(board.children.map((c) => c.label.id)).toEqual(['Reviews'])
    expect(placeOnLabelBoard(task('Remote', ['Meetings']), board)).toBeNull()
  })

  it('reads "No sublabel", then the direct sublabels in sidebar order', () => {
    const cols = labelBoardColumns(shape, [], new Map())!
    expect(cols.map((c) => c.key)).toEqual([LABEL_COLUMN, labelColumnKey('Reviews'), labelColumnKey('Meetings')])
    expect(cols.map((c) => c.sublabel?.name ?? null)).toEqual([null, 'Reviews', 'Meetings'])
  })

  it('places each task once: a grandchild under its child, two siblings in the first, the label alone under No sublabel', () => {
    const tasks = [
      task('Plan', ['Work']),
      task('Agenda', ['Work', 'Meetings']),
      task('Notes for Sam', ['1:1s', 'Home']),
      task('Both', ['Meetings', 'Reviews']),
      task('Review PR', ['Reviews']),
      task('Garden', ['Home']),
    ]
    expect(cards([...tasks, tasks[0]])).toEqual([
      [LABEL_COLUMN, ['Plan']],
      [labelColumnKey('Reviews'), ['Both', 'Review PR']],
      [labelColumnKey('Meetings'), ['Agenda', 'Notes for Sam']],
    ])
    expect(placeOnLabelBoard(tasks[2], shape)).toEqual({ key: labelColumnKey('Meetings'), carried: ['1:1s'] })
    expect(placeOnLabelBoard(tasks[5], shape)).toBeNull()
  })

  it('orders a column by the label\'s manual order, unplaced tasks after', () => {
    const tasks = [task('A', ['Reviews']), task('B', ['Reviews']), task('C', ['Reviews'])]
    expect(cards(tasks, new Map([['C', 0], ['A', 1]]))[1]).toEqual([labelColumnKey('Reviews'), ['C', 'A', 'B']])
  })
})

describe('a drop on another column', () => {
  it('swaps the sublabel and keeps the other labels', () => {
    expect(labelsAfterColumnMove(task('x', ['Meetings', 'urgent']), shape, labelColumnKey('Reviews'))).toEqual(['urgent', 'Reviews'])
  })

  it('drops the grandchild that placed the card', () => {
    expect(labelsAfterColumnMove(task('x', ['1:1s', 'Home']), shape, labelColumnKey('Reviews'))).toEqual(['Home', 'Reviews'])
    // Every label of the old column's subtree leaves, so the card does not stay behind.
    expect(labelsAfterColumnMove(task('x', ['Meetings', '1:1s']), shape, labelColumnKey('Reviews'))).toEqual(['Reviews'])
  })

  it('changes only the first of two sibling sublabels', () => {
    expect(labelsAfterColumnMove(task('x', ['Reviews', 'Meetings']), shape, LABEL_COLUMN)).toEqual(['Meetings', 'Work'])
  })

  it('on No sublabel removes the sublabel and adds the label when missing', () => {
    expect(labelsAfterColumnMove(task('x', ['Reviews']), shape, LABEL_COLUMN)).toEqual(['Work'])
    expect(labelsAfterColumnMove(task('x', ['Work', 'Reviews']), shape, LABEL_COLUMN)).toEqual(['Work'])
  })

  it('from No sublabel adds the sublabel and keeps the label', () => {
    expect(labelsAfterColumnMove(task('x', ['Work', 'Home']), shape, labelColumnKey('Meetings'))).toEqual(['Work', 'Home', 'Meetings'])
  })

  it('writes nothing for its own column, an unknown column or a task off the board', () => {
    expect(labelsAfterColumnMove(task('x', ['1:1s']), shape, labelColumnKey('Meetings'))).toBeNull()
    expect(labelsAfterColumnMove(task('x', ['Work']), shape, LABEL_COLUMN)).toBeNull()
    expect(labelsAfterColumnMove(task('x', ['Work']), shape, labelColumnKey('1:1s'))).toBeNull()
    expect(labelsAfterColumnMove(task('x', ['Home']), shape, labelColumnKey('Reviews'))).toBeNull()
    expect(labelsAfterColumnMove(task('x', ['Work']), shape, 'section:x')).toBeNull()
  })
})
