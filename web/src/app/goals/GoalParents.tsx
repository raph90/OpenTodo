import { useMemo, useState } from 'react'
import type { ParentEdit } from '../../lib/goalActions'
import { goalRelationships } from '../../lib/goalRelationships'
import { t } from '../../lib/i18n'
import type { Goal, GoalLink } from '../../lib/types'
import { Button, Checkbox, Combobox, Input } from '../../ui'

interface ParentRow {
  parentId: string
  weight: string
  contributes: boolean
  blocked: boolean
}

export function useGoalParents(childId: string | undefined, goals: readonly Goal[], links: readonly GoalLink[], initialParentId?: string) {
  const graph = useMemo(() => goalRelationships(goals, links), [goals, links])
  // Compare against what the dialog showed, not what came in through sync after it opened.
  const [opened] = useState(() => [...graph.edges, ...graph.blocked]
    .filter((edge) => edge.childId === childId)
    .map((edge) => ({ ...edge, weight: String(edge.weight), blocked: graph.blocked.includes(edge) })))
  const [rows, setRows] = useState<ParentRow[]>(() => !childId && initialParentId
    ? [{ parentId: initialParentId, weight: '1', contributes: true, blocked: false }] : opened)
  const edits: ParentEdit[] = []
  for (const original of opened) {
    const { parentId, legacy } = original
    const row = rows.find((r) => r.parentId === parentId)
    if (!row) edits.push({ action: 'remove', parentId })
    else if (row.weight !== original.weight || row.contributes !== original.contributes) {
      edits.push({ action: 'edit', parentId, legacy,
        ...(row.weight !== original.weight && { weight: Number(row.weight) }),
        ...(row.contributes !== original.contributes && { contributes: row.contributes }),
      })
    }
  }
  for (const row of rows) {
    if (!opened.some((r) => r.parentId === row.parentId)) {
      edits.push({ action: 'add', parentId: row.parentId, weight: Number(row.weight), contributes: row.contributes })
    }
  }
  const choices = goals.filter((g) => {
    if (g.deleted_at || rows.some((r) => r.parentId === g.id)) return false
    if (!childId) return true
    if (graph.wouldCycle(g.id, childId)) return false
    return !graph.children.get(g.id)?.has(childId) || opened.some((r) => r.parentId === g.id)
  })
  function add(parent: Goal) {
    const original = opened.find((r) => r.parentId === parent.id)
    setRows([...rows, original ?? { parentId: parent.id, weight: '1', contributes: true, blocked: false }])
  }
  return { rows, setRows, choices, add, edits, goals }
}

export function GoalParents({ rows, setRows, choices, add, goals }: ReturnType<typeof useGoalParents>) {
  if (!rows.length && !choices.length) return null
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-meta font-medium text-muted">{t('Parent goals')}</legend>
      {rows.map((row) => {
        const name = goals.find((g) => g.id === row.parentId)?.title ?? t('Goal not found')
        const change = (patch: Partial<ParentRow>) => setRows(rows.map((r) => r === row ? { ...r, ...patch } : r))
        return (
          <div key={row.parentId} className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-body text-default">{name}</span>
              <Button type="button" size="sm" variant="ghost" aria-label={t('Remove {name}', { name })}
                onClick={() => setRows(rows.filter((r) => r !== row))}>{t('Remove')}</Button>
            </div>
            {row.blocked ? <span className="text-meta text-muted">{t('Ignored to prevent a loop')}</span> : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Checkbox label={t('Counts towards parent')} aria-label={t('Counts towards {name}', { name })}
                  checked={row.contributes} onChange={(e) => change({ contributes: e.target.checked })} />
                <label className="flex items-center gap-2 text-meta text-muted">{t('Weight')}
                  <Input type="number" min={1} max={Number.MAX_SAFE_INTEGER} step={1} required className="w-20" data-goal-weight
                    aria-label={t('Weight for {name}', { name })} value={row.weight} onChange={(e) => change({ weight: e.target.value })} />
                </label>
              </div>
            )}
          </div>
        )
      })}
      {choices.length > 0 && <Combobox multiple label={t('Parent goal')} placeholder={t('Add parent')}
        source={choices} getKey={(g) => g.id} getLabel={(g) => g.title} onPick={add} />}
    </fieldset>
  )
}
