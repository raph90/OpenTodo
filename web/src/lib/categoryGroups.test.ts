import { expect, it } from 'vitest'
import { categoryGroups, sortByName } from './categoryGroups'

it('lists each item once per visible category and keeps unlabelled items last', () => {
  const both = { labels: ['z', 'a', 'z', 'missing'] }
  const other = { labels: ['gone'] }
  const groups = categoryGroups([other, both], [
    { id: 'z', name: 'Zoo', deleted_at: null },
    { id: 'gone', name: 'Deleted', deleted_at: 1 },
    { id: 'empty', name: 'Unused', deleted_at: null },
    { id: 'a', name: 'Arts', deleted_at: null },
  ])
  expect(groups.map(({ label, items }) => [label?.name, items])).toEqual([
    ['Arts', [both]], ['Zoo', [both]], [undefined, [other]],
  ])
})

it('preserves the original order and keeps ties stable in both directions', () => {
  const a = { title: 'Apple' }, b = { title: 'Bike' }, c = { title: 'Cake' }
  const alsoB = { title: 'Bike', id: 2 }
  const list = [b, c, a, alsoB]
  expect(sortByName(list, 'asc')).toEqual([a, b, alsoB, c])
  expect(sortByName(list, 'desc')).toEqual([c, b, alsoB, a])
  expect(sortByName(list, 'default')).toEqual([b, c, a, alsoB])
})
