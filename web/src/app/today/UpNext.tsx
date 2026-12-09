// Up next (fork: today-timeline D3): the next timed task, habit not yet kept, or event whose
// time hasn't passed, else the first untimed task (lib/dayTimeline upNext). The phone glance
// shows it as its card; on desktop it is a line under Today's title. A task opens; a habit
// opens its page; an event scrolls to its row in the list and focuses it.
import { useMemo } from 'react'
import { upNext, type DayEntry, type UpNext } from '../../lib/dayTimeline'
import { formatTime as formatWallTime } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useMinuteNow } from '../../lib/timeEntries'
import type { Task } from '../../lib/types'
import { navigate } from '../router'

const hhmm = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }

/** The next thing of the day among the listed tasks and Today's entries, following the clock. */
export function useUpNext(listed: readonly Task[], entries: readonly DayEntry[], today: string, at?: number): UpNext | null {
  const clock = useMinuteNow(at === undefined)
  const now = at ?? clock
  return useMemo(() => upNext(listed.filter((x) => !x.completed_at), entries, today, hhmm(now)), [listed, entries, today, now])
}

export function upNextTitle(n: UpNext): string {
  if (n.kind === 'event') return n.block.event.summary || t('Busy')
  return n.task.title || t('Untitled')
}

/** Opens what Up next names: `openTask` is the screen's own way to open a task. */
export function openUpNext(n: UpNext, openTask: (id: string) => void): void {
  if (n.kind === 'task') return openTask(n.task.id)
  if (n.kind === 'habit') return navigate({ view: 'habits', id: n.task.id })
  const row = document.querySelector<HTMLElement>(`[data-entry-key="event:${n.block.id}"]`)
  row?.scrollIntoView({ block: 'center' })
  row?.querySelector<HTMLElement>('button')?.focus()
}

/**
 * On desktop, Up next joins the date line beside Today's title ("· Up next 09:00 Stretch"), so
 * the page keeps the header and the quick add as its only rows above the list (header-diet).
 * Loaded lazily, outside the first load. Nothing when nothing is next.
 */
export default function UpNextLead({ listed, entries, today, openTask }: { listed: readonly Task[]; entries: readonly DayEntry[]; today: string; openTask: (id: string) => void }) {
  const next = useUpNext(listed, entries, today)
  if (!next) return null
  return (
    <span className="ms-2 inline-flex min-w-0 max-w-full items-baseline gap-1.5" data-up-next={next.kind}>
      <span aria-hidden>·</span>
      <span className="shrink-0 font-medium text-accent">{t('Up next')}</span>
      {next.time && <span className="shrink-0 tabular-nums text-muted">{formatWallTime(next.time)}</span>}
      <button type="button" onClick={() => openUpNext(next, openTask)} data-up-next-open
        className="min-w-0 truncate rounded-control text-start text-default hover:underline focus-visible:outline-2 focus-visible:outline-focus">
        {upNextTitle(next)}
      </button>
    </span>
  )
}
