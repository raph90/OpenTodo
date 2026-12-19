import { readEnum, writeString } from './deviceStorage'
import { createStore } from './store'

const tabs = ['stats', 'goals', 'measures'] as const
export type GoalsTab = typeof tabs[number]
const key = 'ot.goals.tab'
const choice = createStore<GoalsTab | null>('goalsTab', null)

export function preferredGoalsTab(): GoalsTab {
  return choice.get() ?? readEnum(key, tabs, 'stats')
}

export function rememberGoalsTab(tab: GoalsTab) {
  writeString(key, tab)
  choice.set(tab)
}

export function usePreferredGoalsTab() {
  return choice.use() ?? preferredGoalsTab()
}
