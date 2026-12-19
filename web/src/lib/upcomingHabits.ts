import { localDate } from './dates'
import { drawsAsHabitRow } from './projectHabits'
import type { Task } from './types'

/** A deadline can bring a future habit into Today's groups. Only the local due date permits today's check-in. */
export function upcomingHabitRows(today: string, zone: string) {
  const dueToday = (task: Task) => localDate(task.due, zone) === today
  const asHabitRow = (task: Task) => drawsAsHabitRow(task) && dueToday(task)
  return {
    asHabitRow,
    visible(matches: Task[]): Task[] {
      const series = new Set(matches.filter(asHabitRow).map((task) => task.id))
      return series.size ? matches.filter((task) => !task.series_id || !series.has(task.series_id) || !dueToday(task)) : matches
    },
  }
}
