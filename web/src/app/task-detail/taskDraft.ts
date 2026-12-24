import { createContext, useContext } from 'react'
import type { Effect, Reminder, Task } from '../../lib/types'

// Only the template dialog supplies this context. Its task, reminders and
// effects have local identities and must never go through live task actions.
export interface TaskDraft {
  task: Task
  patch: (patch: Partial<Task>) => void
  destination: (project: string | null, section: string | null) => void
  effects: Effect[]
  openEffects: () => void
  activity: (id: string | null) => void
  points: (id: string, amount: number, target?: string) => void
  reminders: Reminder[]
  reminder: (id: string, patch: Partial<Reminder> | null) => void
}

export const TaskDraftContext = createContext<TaskDraft | null>(null)
export const useTaskDraft = () => useContext(TaskDraftContext)
