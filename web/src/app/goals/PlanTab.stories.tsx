// plan-tab-folds: the Goals space's Plan tab for this week, by goal (each goal folds, its
// items under their days) and by day (each day folds and names its goals).
import type { Meta, StoryObj } from '@storybook/react-vite'
import { addDaysISO, logicalToday, weekStartOf } from '../../lib/dates'
import type { Goal, Task } from '../../lib/types'
import { PlanTab } from './PlanTab'

const today = logicalToday()
const week = weekStartOf(today)
const goal = (id: string, title: string) => ({ id, title, start_date: addDaysISO(today, -30), target_date: addDaysISO(today, 60), deleted_at: null, parent_id: null } as unknown as Goal)
const goals = [goal('fit', 'Reach 90kg squat'), goal('irish', 'Learn Irish'), goal('fat', 'Reach 19% body fat')]
let n = 0
const task = (title: string, day: number, goals: string[], done = false): Task => ({
  id: `t${n++}`, title, due: { date: addDaysISO(week, day) }, plan_goal_id: goals[0], plan_goal_ids: goals, labels: [], priority: 4, project_id: null, position: n,
  created_at: 0, deleted_at: null, completed_at: done ? Date.parse(`${addDaysISO(week, day)}T12:00:00`) : null, skipped: false, _clock: {},
} as unknown as Task)
const tasks = [
  task('Lift at the gym', 0, ['fit'], true), task('Do Rua lesson', 0, ['irish'], true), task('Salad bar for lunch', 1, ['fat']),
  task('Lift at the gym', 2, ['fit', 'fat']), task('Do Rua lesson', 3, ['irish']), task('Book a DEXA scan', 4, ['fat']),
]

// The tab remembers its switches on the device: each story sets them first.
const withPlan = (grouping: 'goal' | 'day') => () => {
  localStorage.setItem('ot.plan-tab.length', 'week')
  localStorage.setItem('ot.plan-tab.grouping', grouping)
  localStorage.removeItem('ot.plan-tab.folds')
  return <div className="max-w-3xl p-4"><PlanTab goals={goals} tasks={tasks} today={today} /></div>
}

const meta: Meta = { title: 'Goals/Plan tab' }
export default meta

export const ByGoal: StoryObj = { render: withPlan('goal') }
export const ByDay: StoryObj = {
  render: withPlan('day'),
  // The switch is read once per page, so the story picks By day as a person would.
  play: async ({ canvasElement }) => {
    const button = [...canvasElement.querySelectorAll<HTMLElement>('[data-plan-grouping] button')].find((b) => b.textContent === 'By day')
    button?.click()
  },
}
