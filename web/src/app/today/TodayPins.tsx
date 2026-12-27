// Today's Pinned strip (fork change today-pins): the goals pinned to Today, then the stats,
// measures, activities and habits pinned there, in their order, each a card with its name,
// its reading and a small trend, opening its page. Nothing renders, and no goal or habit
// data is read for it, while nothing is pinned; a pin whose item is gone or whose feature
// is off is left out.
import { useMemo, type ReactNode } from 'react'
import { addDaysISO, weekStartOf } from '../../lib/dates'
import { useGoalsEnabled } from '../../lib/goalPrefs'
import { useHabitsEnabled } from '../../lib/habitPrefs'
import { isOpenHabit, recordsByDate } from '../../lib/habits'
import { t } from '../../lib/i18n'
import { useGoalRows } from '../../lib/localData'
import { setTodayPin, useTodayPinned, useTodayPins, type Pin } from '../../lib/todayPins'
import { MenuItem, type ActionItem } from '../../ui'
import { act } from '../actionError'
import type { Task } from '../../lib/types'
import { ActivityItems, GoalItems, type DashboardItem } from '../DashboardItems'
import { PinnedGoalCards } from '../goals/GoalTrackers'
import { Sparkline } from '../Sparkline'
import { navigate, type Route } from '../router'

interface Card { key: string; name: string; route: Route; reading: () => ReactNode }

export function TodayPins({ today, tasks }: { today: string; tasks: readonly Task[] }) {
  const goalsOn = useGoalsEnabled()
  const habitsOn = useHabitsEnabled()
  const pins = useTodayPins().filter((p) => (p.kind === 'stat' || p.kind === 'measure' ? goalsOn : habitsOn))
  // The goals table is read only while Goals is on (goals D1): with it off, only habit and activity pins.
  return goalsOn ? <WithGoals today={today} tasks={tasks} pins={pins} /> : <Pins today={today} tasks={tasks} pins={pins} goals={false} />
}

function WithGoals({ today, tasks, pins }: { today: string; tasks: readonly Task[]; pins: Pin[] }) {
  const goals = useGoalRows()
  return <Pins today={today} tasks={tasks} pins={pins} goals={goals.some((g) => g.pinned_to_today && !g.deleted_at && !g.done_at)} />
}

function Pins({ today, tasks, pins, goals }: { today: string; tasks: readonly Task[]; pins: Pin[]; goals: boolean }) {
  if (!pins.length && !goals) return null
  const needGoals = pins.some((p) => p.kind === 'stat' || p.kind === 'measure')
  const needActivities = pins.some((p) => p.kind === 'activity')
  const strip = (items: DashboardItem[]) => <PinStrip today={today} pins={pins} items={items} tasks={tasks} goals={goals} />
  const withActivities = (items: DashboardItem[]) => (needActivities ? <ActivityItems today={today}>{(a) => strip([...items, ...a])}</ActivityItems> : strip(items))
  return needGoals ? <GoalItems today={today} showStats={pins.some((p) => p.kind === 'stat')}>{withActivities}</GoalItems> : withActivities([])
}

function PinStrip({ today, pins, items, tasks, goals }: { today: string; pins: Pin[]; items: DashboardItem[]; tasks: readonly Task[]; goals: boolean }) {
  const habits = useHabitCards(today, pins, tasks)
  const cards = useMemo(() => {
    const byRef = new Map<string, Card>(items.map((i) => [`${i.kind}:${i.id}`, { key: `${i.kind}:${i.id}`, name: i.name, route: i.route, reading: i.reading }]))
    for (const h of habits) byRef.set(h.key, h)
    return pins.map((p) => byRef.get(`${p.kind}:${p.id}`)).filter((c): c is Card => !!c)
  }, [items, habits, pins])
  if (!cards.length && !goals) return null
  return (
    <section aria-label={t('Pinned')} className="mb-4 px-2 max-md:px-0" data-today-pins>
      <h2 className="mb-1.5 text-meta font-medium text-muted">{t('Pinned')}</h2>
      <ul className="flex flex-wrap gap-2">
        {goals && <PinnedGoalCards today={today} />}
        {cards.map((c) => (
          <li key={c.key} data-today-pin={c.key}>
            <button type="button" onClick={() => navigate(c.route)}
              className="surface-card flex items-center gap-2.5 rounded-control px-3 py-2 text-start transition-colors hover:bg-hover">
              <span className="max-w-44 truncate text-body font-medium text-default">{c.name}</span>
              <span className="flex items-center gap-2 text-meta tabular-nums text-muted">{c.reading()}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** A pinned habit's card: days kept this week, and a trend of the days kept in each of the last eight weeks. */
function useHabitCards(today: string, pins: Pin[], tasks: readonly Task[]): Card[] {
  return useMemo(() => {
    const wanted = new Set(pins.filter((p) => p.kind === 'habit').map((p) => p.id))
    if (!wanted.size) return []
    const start = weekStartOf(today)
    const out: Card[] = []
    for (const x of tasks) {
      if (!wanted.has(x.id) || !isOpenHabit(x)) continue
      const marks = recordsByDate(x.id, tasks)
      const weeks = Array.from({ length: 8 }, (_, i) => {
        const from = addDaysISO(start, (i - 7) * 7)
        let n = 0
        for (let d = 0; d < 7; d++) { const m = marks.get(addDaysISO(from, d)); if (m === 'done' || m === 'tiny') n++ }
        return n
      })
      const kept = weeks[7]
      out.push({ key: `habit:${x.id}`, name: x.title || t('Untitled'), route: { view: 'habits', id: x.id },
        reading: () => <>{t('{n, plural, one {# day this week} other {# days this week}}', { n: kept })}<Sparkline values={weeks} /></> })
    }
    return out
  }, [today, pins, tasks])
}

/** Pin to Today or Unpin from Today, for a page's menu (today-pins). */
export function PinToTodayItem({ kind, id }: { kind: Pin['kind']; id: string }) {
  const on = useTodayPinned(kind, id)
  return <MenuItem label={on ? t('Unpin from Today') : t('Pin to Today')} icon={on ? 'pin-off' : 'pin'} onSelect={() => act(setTodayPin(kind, id, !on))} data-today-pin-toggle={kind} />
}

/** The same choice as an action menu item (the habit's page). */
export function pinToTodayAction(kind: Pin['kind'], id: string, on: boolean): ActionItem {
  return { kind: 'action', id: 'today-pin', label: on ? t('Unpin from Today') : t('Pin to Today'), icon: on ? 'pin-off' : 'pin', onSelect: () => act(setTodayPin(kind, id, !on)) }
}
