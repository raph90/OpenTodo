// activities D6: the Activities tab (rows, today's and yesterday's totals, the
// empty state), an activity's page and the chip row on the Habits screen.
import type { Meta, StoryObj } from '@storybook/react-vite'
import { dayTotals } from '../../../lib/activities'
import { tallyId } from '../../../lib/habitAmounts'
import type { Effect, Goal, HabitTally, Measure, Task } from '../../../lib/types'
import { ActivitiesTab } from './ActivitiesTab'
import { ActivityChips } from './ActivityChips'
import { ActivityForm } from './ActivityForm'
import { ActivityPage } from './ActivityPage'
import type { ActivitiesModel } from './useActivitiesModel'

const today = '2026-12-16'
const activity = (id: string, title: string, unit: string, step: number, position: number): Task =>
  ({ id, title, habit: true, habit_activity: true, habit_unit: unit, habit_step: step, habit_icon: '', position, completed_at: null, deleted_at: null, series_id: null, _clock: {} }) as unknown as Task
const activities = [
  { ...activity('choc', 'Chocolate', 'g', 20, 1), habit_color: '#22c55e', habit_icon: 'candy' },
  { ...activity('takeaway', 'Takeaway', '', 1, 2), habit_color: '#3b82f6', habit_icon: 'pizza' },
  activity('coffee', 'Coffee', '', 1, 3),
]
const tally = (series: string, date: string, count: number): HabitTally => ({ id: tallyId(series, date, 'phone'), series_id: series, date, device: 'phone', count, created_at: 0, deleted_at: null, _clock: {} }) as HabitTally
const tallies = [tally('choc', today, 45), tally('coffee', today, 2), tally('takeaway', '2026-12-15', 1), tally('choc', '2026-12-15', 20),
  ...[2, 5, 9, 12, 19].map((d) => tally('takeaway', `2026-12-${String(d).padStart(2, '0')}`, 1))]
const measures = [{ id: 'spend', title: 'Takeaway spend', unit: '£', kind: 'counted', format: 'number', places: 0, deleted_at: null } as Measure]
const goals = [{ id: 'treats', title: '≤ 600 treat kcal', metric_kind: 'average', metric_source: 'activities', metric_unit: 'kcal', deleted_at: null } as Goal]
const effect = (id: string, source: string, kind: string, target: string, amount: number): Effect =>
  ({ id, source_kind: 'activity', source_id: source, target_kind: kind, target_id: target, amount, position: 0, created_at: 0, deleted_at: null, _clock: {} }) as Effect
const effects = [effect('e1', 'takeaway', 'measure', 'spend', 14), effect('e2', 'takeaway', 'goal', 'treats', 1200), effect('e3', 'choc', 'goal', 'treats', 5.3)]

function model(list: Task[]): ActivitiesModel {
  return {
    activities: list, logged: list, tasks: list, tallies, today, yesterday: '2026-12-15', measures, goals, stats: [],
    statGroups: () => [{ stat: null, activities: list }],
    effectsOf: (id) => effects.filter((e) => e.source_id === id),
    effectsOn: (kind, id) => effects.filter((e) => e.target_kind === kind && e.target_id === id),
    totals: (id) => dayTotals(id, tallies),
  }
}

const meta: Meta = { title: 'Habits/Activities' }
export default meta
export const Tab: StoryObj = { render: () => <ActivitiesTab model={model(activities)} onNew={() => {}} /> }
export const Empty: StoryObj = { render: () => <ActivitiesTab model={model([])} onNew={() => {}} /> }
export const Page: StoryObj = { render: () => <ActivityPage id="takeaway" model={model(activities)} /> }
export const Edit: StoryObj = { render: () => <ActivityForm activity={activities[1]} onClose={() => {}} /> }
export const Chips: StoryObj = { render: () => <ActivityChips tasks={activities} today={today} /> }
