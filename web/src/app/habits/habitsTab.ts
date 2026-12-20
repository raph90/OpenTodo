import { createStoredValue } from '../../lib/deviceStorage'

export type HabitsTab = 'habits' | 'activities'

// The Habits space's tab is remembered on the device (activities D6).
export const storedHabitsTab = createStoredValue<HabitsTab>('ot.habits.tab', { parse: (raw) => (raw === 'activities' ? 'activities' : 'habits'), serialize: (v) => v })

/**
 * The tab a Habits route shows: its own, a habit's page's, or the one chosen last for a bare
 * /habits. A phone shows its Habits screen for a bare /habits whatever was chosen (Shell).
 */
export function habitsTabOf(route: { id?: string; tab?: 'activities' }, stored: HabitsTab, phone = false): HabitsTab {
  return route.tab ?? (route.id || phone ? 'habits' : stored)
}
