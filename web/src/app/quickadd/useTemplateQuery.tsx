import { useRef, useState, type KeyboardEvent } from 'react'
import { useTaskTemplates } from '../../lib/localData'
import { t } from '../../lib/i18n'
import { act } from '../actionError'
import { showBulkToast } from '../bulk/toastStore'

function score(name: string, query: string) {
  const title = name.toLocaleLowerCase()
  if (title.startsWith(query)) return 0
  let at = 0
  for (const char of query) {
    const next = title.indexOf(char, at)
    if (next < 0) return Infinity
    at = next + 1
  }
  return at
}

export function useTemplateQuery(value: string, change: (s: string) => void) {
  const active = /^t:/i.test(value)
  const query = value.slice(2).trim().toLocaleLowerCase()
  const items = useTaskTemplates(active)
  const matches = active ? (items ?? []).map(item => ({ item, rank: score(item.name, query) }))
    .filter(x => Number.isFinite(x.rank)).sort((a, b) => a.rank - b.rank).slice(0, 6) : []
  const [cursor, setCursor] = useState({ query: '', index: 0 })
  const index = cursor.query === query && cursor.index < matches.length ? cursor.index : 0
  const busy = useRef(false)
  const latest = useRef(value)
  latest.current = value
  function pick(id = matches[index]?.item.id) {
    if (!id || busy.current) return
    busy.current = true
    act(import('../../lib/taskTemplates').then(m => m.createFromTemplate(id)).then(() => {
      if (latest.current === value) change('')
      showBulkToast(t('Task created'), null)
    }).finally(() => { busy.current = false }))
  }
  function key(e: KeyboardEvent) {
    if (!active || !['ArrowUp', 'ArrowDown', 'Enter', 'Escape'].includes(e.key)) return false
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Escape') change('')
    else if (e.key === 'Enter') pick()
    else if (matches.length) setCursor({ query, index: (index + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length })
    return true
  }
  const list = active && <div role="group" aria-label={t('Task templates')} className="px-3 py-1">
    {matches.map(({ item }, i) => <button key={item.id} type="button" aria-current={i === index}
      className="block min-h-11 w-full truncate rounded-control px-2 text-start hover:bg-hover aria-current:bg-selected-row"
      onMouseDown={e => e.preventDefault()} onClick={() => pick(item.id)}>{item.name}</button>)}
    {items && !matches.length && <span className="text-meta text-muted">{t('No matching templates')}</span>}
  </div>
  return { active, list, key, pick }
}
