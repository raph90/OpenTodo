import type { Label } from './types'

export type NameOrder = 'default' | 'asc' | 'desc'

export function sortByName<T extends { title: string }>(items: T[], order: NameOrder): T[] {
  if (order === 'default') return items
  const direction = order === 'asc' ? 1 : -1
  return [...items].sort((a, b) => direction * a.title.localeCompare(b.title))
}

type Category = Pick<Label, 'id' | 'name' | 'deleted_at'>

export function categoryGroups<T extends { labels?: string[] }>(items: readonly T[], labels: readonly Category[]) {
  const groups = new Map(labels.filter((l) => !l.deleted_at).sort((a, b) => a.name.localeCompare(b.name))
    .map((label) => [label.id, { label, items: [] as T[] }]))
  const other = { label: null, items: [] as T[] }
  for (const item of items) {
    let grouped = false
    for (const id of new Set(item.labels)) {
      const group = groups.get(id)
      if (!group) continue
      group.items.push(item)
      grouped = true
    }
    if (!grouped) other.items.push(item)
  }
  return [...groups.values(), other].filter((g) => g.items.length)
}
