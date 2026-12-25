// A list preview omits the source of drawings. Search still indexes it (notes-atlas D5).
import { drawKind } from './drawKind'

const DISPLAY_MATH = /\$\$[\s\S]*?\$\$/g
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/

export function withoutDrawn(md: string): string {
  if (!md.includes('```') && !md.includes('~~~')) return md.replace(DISPLAY_MATH, '')
  const lines: string[] = []
  let fence = '', drawn = false
  for (const line of md.split('\n')) {
    const match = FENCE.exec(line.trimEnd())
    if (fence) {
      if (!drawn) lines.push(line)
      // A closing fence uses the same marker, at least as many times, with no info string.
      if (match && !match[2] && match[1].startsWith(fence)) fence = ''
    } else if (match) {
      fence = match[1]
      drawn = drawKind(match[2].trim().split(/\s+/, 1)[0]) !== null
      if (!drawn) lines.push(line)
    } else lines.push(line)
  }
  return lines.join('\n').replace(DISPLAY_MATH, '')
}
