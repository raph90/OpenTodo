// The all-day section of Day and Week folded to one row (OpenSpec change calendar-allday-fold D4):
// kept on this device only, never synced, one choice for Day and Week; open until folded.
import { createStoredValue } from '../../lib/deviceStorage'

export const ALL_DAY_FOLD_KEY = 'calendar.allDayFold'

export type AllDayFold = 'closed' | null

const fold = createStoredValue<AllDayFold>(ALL_DAY_FOLD_KEY, {
  parse: (raw) => (raw === 'closed' ? raw : null),
  serialize: (v) => v,
})

export const useAllDayFold = fold.use
export const setAllDayFold = (v: AllDayFold) => fold.set(v)
