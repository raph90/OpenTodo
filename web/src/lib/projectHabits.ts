// A habit in a project's list (fork: project-habit-rows): the habit series is drawn once, as
// Today's habit row, in its own place among the project's tasks; the records that row stands
// for (entries moved to another day, done or skipped days) are not listed. Pure.
import { dayStateOf, habitCheckDay } from './habitDay'
import { habitRowsOf, isGraduated, isOpenHabit } from './habits'
import type { Task } from './types'

/** The series a project list draws as the habit row: open, live and not graduated (graduated ones are in no list). */
export function drawsAsHabitRow(task: Task): boolean {
  return isOpenHabit(task) && !isGraduated(task)
}

/** A record of a habit the list draws as its row (a moved entry, a done or skipped day): left out, so the habit shows once. */
export function isOpenHabitRecord(task: Task, byId: ReadonlyMap<string, Task>): boolean {
  const series = task.series_id ? byId.get(task.series_id) : undefined
  return !!series && drawsAsHabitRow(series)
}

/** Index only the matches: a filter can match a moved entry without matching its series. */
export function consolidateHabitMatches(tasks: Task[], here: ReadonlyMap<string, Task>): Task[] {
  const matches = new Set(tasks.map((task) => task.id))
  return tasks.filter((task) => !task.series_id || !matches.has(task.series_id) || !isOpenHabitRecord(task, here))
}

/** Today's mark on the habit's row, as Today's strip reads it: kept (done or tiny), skipped, or none. */
export function habitTodayMark(series: Task, tasks: readonly Task[], today: string): 'kept' | 'skipped' | null {
  const date = habitCheckDay(series, today)
  const state = dayStateOf(series, habitRowsOf(tasks)(series), date, date)
  return state === 'done' || state === 'tiny' ? 'kept' : state === 'skipped' ? 'skipped' : null
}
