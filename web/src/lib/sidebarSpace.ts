// Which spaces are on (habits-space D3): Tasks, Notes, Habits and Goals. The sidebar no
// longer switches between them (steady-sidebar): it shows the same groups on every screen,
// with an entry for each space that is on.
import { useFeatures } from './features'
import { useGoalsEnabled } from './goalPrefs'
import { useHabitsEnabled } from './habitPrefs'
import { useWorkspaceState } from './localData'
import { useMemo } from 'react'

export type Space = 'tasks' | 'notes' | 'habits' | 'goals'

/**
 * The spaces that are on (habits-space D3): Tasks, then Notes with the workspace's
 * Notes on, then Habits with Habits on; none in All workspaces.
 */
export function useSpaces(): Space[] {
  const on = useFeatures()
  const habits = useHabitsEnabled()
  const goals = useGoalsEnabled()
  const all = !!useWorkspaceState().all
  const notes = on('notes')
  return useMemo(() => all ? [] : (['tasks', notes && 'notes', habits && 'habits', goals && 'goals'] as const).filter((s): s is Space => !!s), [all, notes, habits, goals])
}
