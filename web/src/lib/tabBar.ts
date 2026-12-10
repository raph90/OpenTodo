// The phone tab bar's destinations (fork: tab-bar-choice): three tabs the user picks from
// Inbox, Today, Upcoming, Anytime, Calendar, Habits, Views and Focus, kept on this device
// (a layout choice of one phone, never synced). With nothing saved the bar keeps its
// default: Inbox, Today and Upcoming in the user's destination order (tabBarDestinations).
import { createStoredValue } from './deviceStorage'

export const TAB_CHOICES = ['inbox', 'today', 'upcoming', 'anytime', 'calendar', 'habits', 'views', 'focus'] as const
export type TabChoice = (typeof TAB_CHOICES)[number]

/** How many tabs the bar holds. */
export const TAB_COUNT = 3

export const TAB_BAR_KEY = 'opentodo.tabBar'

/** The stored choice: exactly three known destinations, none twice; anything else reads as none. */
export function parseTabChoice(raw: string | null): TabChoice[] | null {
  const ids = (raw ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  if (ids.length !== TAB_COUNT || new Set(ids).size !== TAB_COUNT) return null
  return ids.every((id) => (TAB_CHOICES as readonly string[]).includes(id)) ? (ids as TabChoice[]) : null
}

// Another tab of the app changing it applies here too (the storage event).
const choice = createStoredValue<TabChoice[] | null>(TAB_BAR_KEY, {
  parse: parseTabChoice,
  serialize: (ids) => (ids ? ids.join(',') : null),
}, { crossTab: true, server: null })

/** The saved choice on this device, or null for the default. */
export const readTabChoice = choice.get
/** Saves the three tabs (null goes back to the default); the bar follows at once. */
export const setTabChoice = choice.set
export const useTabChoice = choice.use

/**
 * The tabs the bar shows: the saved choice (else `fallback`, the default), each destination
 * that is off (`available`, e.g. Habits while habits are off) giving its place to the first
 * of `fallback` the bar does not hold yet.
 */
export function resolveTabs(saved: readonly TabChoice[] | null, fallback: readonly TabChoice[], available: (id: TabChoice) => boolean): TabChoice[] {
  const base = saved ?? fallback
  const out = base.map((id) => (available(id) ? id : null))
  const spare = [...fallback, ...TAB_CHOICES].filter((id) => available(id) && !out.includes(id))
  return out.map((id) => id ?? spare.shift()!)
}
