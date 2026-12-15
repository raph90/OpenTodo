// The week at a glance above the Habits screen's board (OpenSpec change habits-board,
// design D3): Today as a ring and "2 of 5", the share of the last seven days' due days
// kept, and the longest running streak with its habit. From the device's rows only.
import { useMemo, type ReactNode } from 'react'
import { weekProgress, type DayProgress } from '../../lib/habitDay'
import { habitStats, habitTarget, type HabitOptions } from '../../lib/habits'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { Icon, type HueName, type IconName } from '../../ui'

const R = 16
const C = 2 * Math.PI * R

/** A tile: a coloured badge with its icon, the label, the value and a note (fork: habits-cards). */
function Tile({ testId, hue, icon, label, value, note, shape }: { testId: string; hue: HueName; icon: IconName; label: string; value: string; note?: string; shape?: ReactNode }) {
  return (
    <div className="surface-card flex min-w-0 items-center gap-3 p-3" data-tile={testId} data-hue={hue}>
      <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-hue-soft text-hue-solid"><Icon name={icon} size="md" /></span>
      <div className="min-w-0 flex-1">
        <dt className="text-meta text-muted">{label}</dt>
        <dd className="text-display tabular-nums text-strong" data-tile-value>{value}</dd>
        {note && <dd className="truncate text-hint text-muted">{note}</dd>}
      </div>
      {shape}
    </div>
  )
}

function TodayTile({ progress }: { progress: DayProgress }) {
  const share = progress.due ? progress.kept / progress.due : 0
  const ring = (
    <svg viewBox="0 0 40 40" width="44" height="44" className="shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="20" cy="20" r={R} fill="none" strokeWidth="4" className="stroke-(--border-color-default)" />
      {share > 0 && <circle cx="20" cy="20" r={R} fill="none" strokeWidth="4" strokeLinecap="round" className="stroke-hue-solid" strokeDasharray={`${C * share} ${C}`} />}
    </svg>
  )
  return <Tile testId="today" hue="green" icon="check" label={t('Today')} value={progress.due ? t('{kept} of {of}', { kept: progress.kept, of: progress.due }) : '–'} shape={ring} />
}

export function HabitsOverview({ habits, rowsOf, today, opts, progress }: {
  habits: readonly Task[]
  rowsOf: (t: Task) => readonly Task[]
  today: string
  opts?: HabitOptions
  progress: DayProgress
}) {
  const { week, best } = useMemo(() => {
    const d = new Date(`${today}T00:00:00Z`)
    const dates = Array.from({ length: 7 }, (_, i) => new Date(d.getTime() - (6 - i) * 86_400_000).toISOString().slice(0, 10))
    // A target habit's streak counts weeks, so it is left out of the longest run of days.
    let best: { n: number; title: string } | null = null
    for (const x of habits) {
      if (habitTarget(x)) continue
      const n = habitStats(x, rowsOf(x), today, opts)?.current ?? 0
      if (n > 0 && (!best || n > best.n)) best = { n, title: x.title || t('Untitled') }
    }
    return { week: weekProgress(habits, rowsOf, dates, today, opts), best }
  }, [habits, rowsOf, today, opts])
  return (
    <dl className="mb-4 grid max-w-[60rem] grid-cols-1 gap-3 min-[30rem]:grid-cols-3" data-habits-overview>
      <TodayTile progress={progress} />
      <Tile testId="week" hue="blue" icon="calendar-days" label={t('Last 7 days')} value={week.due ? `${Math.round((week.kept / week.due) * 100)} %` : '–'}
        note={week.due ? t('{kept} of {of}', { kept: week.kept, of: week.due }) : undefined} />
      <Tile testId="streak" hue="orange" icon="flame" label={t('Streak')} value={best ? t('{n, plural, one {# day} other {# days}}', { n: best.n }) : '–'} note={best?.title} />
    </dl>
  )
}
