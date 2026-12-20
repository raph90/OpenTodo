// goal-plans D7: a goal's plan, its weeks to the end date with a missed and kept item, and the Add to plan panel's rows.
import type { Meta, StoryObj } from '@storybook/react-vite'
import { addDaysISO, logicalToday } from '../../lib/dates'
import type { Goal, Task } from '../../lib/types'
import { GoalPlan } from './GoalPlan'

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
export const Plan: StoryObj = { render: () => <GoalPlan goal={goal} tasks={tasks} effects={[]} today={today} /> }
export const Empty: StoryObj = { render: () => <GoalPlan goal={goal} tasks={[]} effects={[]} today={today} /> }
