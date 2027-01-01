// goal-plans D7: a goal's plan, its weeks to the end date with a missed and kept item, and the Add to plan panel's rows.
import type { Meta, StoryObj } from '@storybook/react-vite'
import { addDaysISO, logicalToday, weekStartOf } from '../../lib/dates'
import { periodDays } from '../../lib/goalPlan'
import type { PlanCircle, SectorItem } from '../../lib/goalPlanLinks'
import type { Goal, Task } from '../../lib/types'
import { GoalPlan } from './GoalPlan'
import { PeriodCircles, SectorList } from './planLinked'

const today = logicalToday()
const goal = { id: 'g', title: 'Body fat 19%', start_date: addDaysISO(today, -10), target_date: addDaysISO(today, 26), deleted_at: null } as unknown as Goal
const noon = (d: string) => Date.parse(`${d}T12:00:00`)
let n = 0
const task = (title: string, d: number, done?: number): Task => ({
  id: `t${n++}`, title, due: { date: addDaysISO(today, d) }, plan_goal_id: 'g', labels: [], priority: 4, project_id: null, position: n,
  created_at: 0, deleted_at: null, completed_at: done === undefined ? null : noon(addDaysISO(today, done)), skipped: false, _clock: {},
} as unknown as Task)
const tasks = [task('Gym: legs', -3, -3), task('Meal prep', -1), task('Salad', 0), task('Gym: pull', 2), task('Book a DEXA scan', 4)]

const meta: Meta = { title: 'Goals/Plan' }
export default meta
export const Plan: StoryObj = { render: () => <GoalPlan goal={goal} tasks={tasks} today={today} /> }
export const Empty: StoryObj = { render: () => <GoalPlan goal={goal} tasks={[]} today={today} /> }

// A linked habit's circles for this week and a week's sector tasks (goal-plan-linked-items).
const week = periodDays({ from: weekStartOf(today), to: addDaysISO(weekStartOf(today), 6) })
const swim = { id: 'swim', title: 'Swim', habit: true, habit_color: 'blue' } as unknown as Task
const circle = (index: number, day: string | null, filled: boolean): PlanCircle =>
  ({ series: swim, period: 'week', from: week[0], to: week[6], index, day, filled, status: filled ? 'kept' : 'pending', lineage: [{ id: 'swim', start: null }] })
const sector: SectorItem[] = [
  { task: task('Write the speech', 0), key: week[0], quarter: null, status: 'pending' },
  { task: task('Order the flowers', 0), key: week[0], quarter: 1, status: 'pending' },
]
export const Linked: StoryObj = {
  render: () => (
    <div className="max-w-xl">
      <PeriodCircles circles={[circle(0, week[0], true), circle(1, week[3], false), circle(2, null, false)]} goalId="g" days={week} today={today} />
      <SectorList items={sector.map((s) => ({ ...s, task: { ...s.task, due: null } }))} days={week} today={today} />
    </div>
  ),
}
