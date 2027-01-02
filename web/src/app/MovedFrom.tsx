import { formatDate } from '../lib/dates'
import { t } from '../lib/i18n'
import { Badge } from '../ui'

/** The spoken words of a moved occurrence's pill, for a row or block that builds its own name (moved-occurrence-mark). */
export function movedFromName(from: string | null): string {
  return from ? t('moved from {date}', { date: formatDate(from, 'full') }) : ''
}

/**
 * The pill of a moved occurrence (moved-occurrence-mark D2): "from Sat 26 Dec", tinted, after the title.
 * `from` is `movedFrom(task)`. The row's or block's own name reads it (`movedFromName`), so the pill is hidden from
 * assistive technology.
 */
export function MovedFrom({ from, className }: { from: string | null; className?: string }) {
  if (!from) return null
  return (
    <span aria-hidden data-moved-from={from} className={`inline-flex min-w-0 shrink ${className ?? ''}`}>
      <Badge hue="blue">{t('from {date}', { date: formatDate(from, 'long') })}</Badge>
    </span>
  )
}

/** The pill with its spoken words, for a row whose name is its content (moved-occurrence-mark D3). */
export function MovedMark({ from, className }: { from: string | null; className?: string }) {
  if (!from) return null
  return <><span className="sr-only">, {movedFromName(from)}</span><MovedFrom from={from} className={className} /></>
}
