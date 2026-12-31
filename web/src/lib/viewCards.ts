import { t } from './i18n'

export const MAX_CARDS = 100

export function viewCard(ref: string) {
  const [, id, action, kind, target] = /^([^:]+):([^:]+):([^:]+):(.+)$/.exec(ref) ?? []
  if (!id?.trim() || !target?.trim()) return null
  if (id === 'panel' && action !== 'log') return null
  if (kind === 'activity' && (action === 'log' || action === 'open')) return { id, action, kind, target } as const
  if (kind === 'habit' && (action === 'check' || action === 'open')) return { id, action, kind, target } as const
  return null
}

export function checkCards(cards: string[], panels: string[]) {
  const ids = new Set<string>()
  for (const ref of cards) {
    const card = viewCard(ref)
    if (!card || cards.length > MAX_CARDS || (card.id === 'panel' && !panels.includes(`activity:${card.target}`))) throw new Error(t('Invalid card'))
    const key = card.id === 'panel' ? ref : card.id
    if (ids.has(key)) throw new Error(t('Duplicate card'))
    ids.add(key)
  }
}

export function moveCard(cards: string[], index: number, direction: -1 | 1): string[] {
  const next = [...cards]
  const at = index + direction
  if (at >= 0 && at < cards.length) next.splice(at, 0, ...next.splice(index, 1))
  return next
}
