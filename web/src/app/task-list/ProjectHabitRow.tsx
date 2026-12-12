// A habit in a project's list (fork: project-habit-rows): Today's habit row (HabitEntryRow) for
// the habit's series task, in the task's own place. It reads today's mark from the device's rows
// itself, so a check-in redraws it without the list's row cache knowing about the records.
// Its check-in is the Habits board's: a habit due later checks in early with the "later" mark.
// Loaded with the first habit a project list draws, outside the first load (bundle budget).
import { useMemo } from 'react'
import { localDueOf } from '../../lib/dates'
import { amountsOf, habitGoal, habitRowsOf, type HabitStats } from '../../lib/habits'
import { NO_TASKS, useLiveTasks } from '../../lib/liveTasks'
import { useHabitTallies } from '../../lib/localData'
import { habitTodayMark } from '../../lib/projectHabits'
import { hasInstances } from '../../lib/habitTimes'
import { t } from '../../lib/i18n'
import type { Project, Task } from '../../lib/types'
import { checkInName, checkStateOf, onCheck, threadDaysOf } from '../habits/HabitRow'
import { habitHue } from '../habits/habitText'
import { checkInInstanceWithUndo } from '../habits/habitUndo'
import { useHabitOptions } from '../habits/useHabitOptions'
import { useInstancesView } from '../habits/useHabitsModel'
import { HabitEntryRow, type HabitRowBinding } from '../today/DayEntryRow'
import { useToday } from '../useViews'

export default function ProjectHabitRow({ task, project, stats, separator, slotsOff, timeColumn, bind }: {
  task: Task; project?: Project; stats?: HabitStats | null; separator: boolean; slotsOff?: string; timeColumn: boolean; bind: HabitRowBinding
}) {
  const all = useLiveTasks() ?? NO_TASKS
  const today = useToday()
  const opts = useHabitOptions()
  const mark = useMemo(() => habitTodayMark(task, all, today), [task, all, today])
  const rows = useMemo(() => habitRowsOf(all)(task), [all, task])
  // The board's check state (HabitBoard's Day): due, kept, or later (not due today, checks in early).
  const state = checkStateOf(task, rows, today, opts)
  // Only a habit made of instances and due today checks in its next instance (habit-times D6); one due later checks in early.
  const instances = useInstancesView(useMemo(() => [task], [task]))
  const multi = state === 'due' && hasInstances(task, instances.timesOf(task))
  // An amount habit's circle fills by today's share, as its strip card does (habit-targets D2).
  const tallies = useHabitTallies()
  const goal = habitGoal(task)
  const amountShare = useMemo(() => (goal > 0 ? Math.min(1, (amountsOf(new Set([task.id]), tallies).get(today) ?? 0) / goal) : undefined), [goal, task.id, tallies, today])
  // A habit made of instances fills by today's share and reads "2 of 3", as the board's today (withShares, habit-times D6).
  const part = useMemo(() => threadDaysOf(task, rows, today, opts, instances).at(-1)?.share, [task, rows, today, opts, instances])
  const share = amountShare ?? (part && mark !== 'kept' ? part.done / part.total : undefined)
  const name = checkInName(task, state, today)
  // The time shows in the list's time column only, so the titles line up with the task rows'.
  const time = timeColumn ? localDueOf(task.due)?.time ?? null : null
  const board = { onCheck: () => (multi ? checkInInstanceWithUndo(task.id, null) : onCheck(task, state)), checkName: part ? `${name}, ${t('{done} of {total}', part)}` : name, later: state === 'later' }
  return (
    <HabitEntryRow entryKey={`habit:${task.id}`} task={task} kept={mark === 'kept'} skipped={mark === 'skipped'} share={share} time={time}
      hue={habitHue(task, project?.color ?? null)} project={project} separator={separator} slotsOff={slotsOff} streak={stats} bind={{ ...bind, ...board }} />
  )
}
