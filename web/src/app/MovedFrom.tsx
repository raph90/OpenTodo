import { formatDate } from '../lib/dates'
import { t } from '../lib/i18n'
import { Badge } from '../ui'

/** The spoken words of a moved occurrence's pill, for a row or block that builds its own name (moved-occurrence-mark). */
export function movedFromName(from: string | null): string {
  return from ? t('moved from {date}', { date: formatDate(from, 'full') }) : ''
}

/** The pill's words, "from Sat 26 Dec": also a native row's fact text. */
export function movedFromText(from: string): string {
  return t('from {date}', { date: formatDate(from, 'long') })
}

/**
 * The pill of a moved occurrence (moved-occurrence-mark D2): "from Sat 26 Dec", tinted, after the title.
 * `from` is `movedFrom(task)`. The row's or block's own name reads it (`movedFromName`), so the pill is hidden from
 * assistive technology.
 */
export function MovedFrom({ from, compact = false, className }: { from: string | null; compact?: boolean; className?: string }) {
  if (!from) return null
  // Compact: a calendar block's pill takes the block's own line height, so a 15-minute block still shows it (PR 223 review).
  if (compact) return <span aria-hidden data-moved-from={from} data-compact="" data-hue="blue" className={`min-w-0 shrink truncate rounded-chip bg-hue-soft px-1 font-medium leading-[inherit] text-hue ${className ?? ''}`}>{movedFromText(from)}</span>
  return (
    <span aria-hidden data-moved-from={from} className={`inline-flex min-w-0 shrink ${className ?? ''}`}>
      <Badge hue="blue">{movedFromText(from)}</Badge>
    </span>
  )
}

/** The pill with its spoken words, for a row whose name is its content (moved-occurrence-mark D3). */
export function MovedMark({ from, className }: { from: string | null; className?: string }) {
  if (!from) return null
  return <><span className="sr-only">, {movedFromName(from)}</span><MovedFrom from={from} className={className} /></>
}
