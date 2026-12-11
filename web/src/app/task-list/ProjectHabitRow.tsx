// A habit in a project's list (fork: project-habit-rows): Today's habit row (HabitEntryRow) for
// the habit's series task, in the task's own place. It reads today's mark from the device's rows
// itself, so a check-in redraws it without the list's row cache knowing about the records.
// Loaded with the first habit a project list draws, outside the first load (bundle budget).
import { useMemo } from 'react'
import { localDueOf } from '../../lib/dates'
import { amountsOf, habitGoal, type HabitStats } from '../../lib/habits'
import { NO_TASKS, useLiveTasks } from '../../lib/liveTasks'
import { useHabitTallies } from '../../lib/localData'
import { habitTodayMark } from '../../lib/projectHabits'
import type { Project, Task } from '../../lib/types'
import { habitHue } from '../habits/habitText'
import { HabitEntryRow, type HabitRowBinding } from '../today/DayEntryRow'
import { useToday } from '../useViews'

export default function ProjectHabitRow({ task, project, stats, separator, slotsOff, timeColumn, bind }: {
  task: Task; project?: Project; stats?: HabitStats | null; separator: boolean; slotsOff?: string; timeColumn: boolean; bind: HabitRowBinding
}) {
  const all = useLiveTasks() ?? NO_TASKS
  const today = useToday()
  const mark = useMemo(() => habitTodayMark(task, all, today), [task, all, today])
  // An amount habit's circle fills by today's share, as its strip card does (habit-targets D2).
  const tallies = useHabitTallies()
  const goal = habitGoal(task)
  const share = useMemo(() => (goal > 0 ? Math.min(1, (amountsOf(new Set([task.id]), tallies).get(today) ?? 0) / goal) : undefined), [goal, task.id, tallies, today])
  // The time shows in the list's time column only, so the titles line up with the task rows'.
  const time = timeColumn ? localDueOf(task.due)?.time ?? null : null
  return (
    <HabitEntryRow entryKey={`habit:${task.id}`} task={task} kept={mark === 'kept'} skipped={mark === 'skipped'} share={share} time={time}
      hue={habitHue(task, project?.color ?? null)} project={project} separator={separator} slotsOff={slotsOff} inSlot={false} streak={stats} bind={bind} />
  )
}
