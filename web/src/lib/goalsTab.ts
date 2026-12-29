import { readEnum, writeString } from './deviceStorage'
import { createStore } from './store'

const tabs = ['stats', 'goals', 'measures', 'plan'] as const
export type GoalsTab = typeof tabs[number]
const key = 'ot.goals.tab'
const choice = createStore<{ unsaved: GoalsTab | null }>('goalsTab', { unsaved: null })

export function preferredGoalsTab(): GoalsTab {
  return choice.get().unsaved ?? readEnum(key, tabs, 'stats')
}

export function rememberGoalsTab(tab: GoalsTab) {
  // A successful write can be superseded by another window before the next visit.
  choice.set({ unsaved: writeString(key, tab) ? null : tab })
}

export function usePreferredGoalsTab() {
  return choice.use().unsaved ?? readEnum(key, tabs, 'stats')
}
