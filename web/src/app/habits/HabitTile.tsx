// A habit's icon in a tile of its colour (fork: habits-cards): the icon picked in the
// habit form, else the title's leading emoji, else the title's first letter.
import type { Task } from '../../lib/types'
import { CatalogueIcon } from '../../ui'

/** A title's leading emoji and the rest, "🧘 Morning stretch" → ["🧘", "Morning stretch"]. */
const LEAD = /^(\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*)\s*/u

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
function firstGrapheme(text: string): string | undefined {
  return graphemes.segment(text)[Symbol.iterator]().next().value?.segment
}

export function splitLead(title: string): { emoji: string | null; rest: string } {
  const m = LEAD.exec(title)
  return m && m[0].length < title.length ? { emoji: m[1], rest: title.slice(m[0].length) } : { emoji: null, rest: title }
}

/**
 * The title as the tile leaves it: a leading emoji the tile shows is not repeated, and a
 * picked icon leaves the title whole.
 */
export function tileTitle(series: Pick<Task, 'title' | 'habit_icon'>, untitled: string): string {
  const title = series.title || untitled
  return series.habit_icon ? title : splitLead(title).rest
}

export function HabitTile({ series, size = 'md' }: { series: Pick<Task, 'title' | 'habit_icon'>; size?: 'sm' | 'md' }) {
  const box = size === 'md' ? 'h-10 w-10 rounded-control' : 'h-8 w-8 rounded-chip'
  const title = series.title ?? ''
  // The tile's emoji is the leading one even when it is the whole title ("💧"), which stays in the title.
  const emoji = LEAD.exec(title)?.[1] ?? null
  // A whole grapheme, not half a surrogate pair.
  const letter = (firstGrapheme(splitLead(title).rest.trim()) ?? '·').toLocaleUpperCase()
  const fallback = emoji
    ? <span className={size === 'md' ? 'text-heading leading-none' : 'text-body leading-none'}>{emoji}</span>
    : <span className={`font-semibold text-hue ${size === 'md' ? 'text-body' : 'text-meta'}`}>{letter}</span>
  return (
    <span aria-hidden="true" data-habit-tile className={`flex shrink-0 items-center justify-center bg-hue-soft text-hue-solid ${box}`}>
      {series.habit_icon ? <CatalogueIcon name={series.habit_icon} size={size === 'md' ? 'md' : 'sm'} fallback={fallback} /> : fallback}
    </span>
  )
}
