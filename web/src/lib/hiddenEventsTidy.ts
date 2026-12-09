// The daily tidy of hidden calendar events (fork: hide-events): while this tab leads sync,
// it checks every few hours and drops occurrences that lapsed (lib/eventVisibility.ts). It
// writes only when something lapsed, so at most once a day, and only in the leading tab, so
// two tabs never race; a device that is offline writes when it next leads.
import { db } from './db'
import { logicalToday } from './dates'
import { tidyHiddenEvents } from './eventVisibility'
import { onLeadership } from './sync'
import { USER_PREFS_ID } from './userPrefs'

const CHECK_MS = 6 * 60 * 60 * 1000

async function tidyOnce(): Promise<void> {
  const row = await db.userPrefs.get(USER_PREFS_ID)
  const calendars = (await db.calendarSubscriptions.toArray()).map((s) => s.id)
  await tidyHiddenEvents(row, { today: logicalToday(), calendars })
}

/** Starts following leadership; returns a stop function. */
export function startHiddenEventsTidy(): () => void {
  let timer: ReturnType<typeof setInterval> | null = null
  const stop = () => { if (timer) clearInterval(timer); timer = null }
  const run = () => { void tidyOnce().catch(() => undefined) }
  const off = onLeadership((leading) => {
    stop()
    if (!leading) return
    run()
    timer = setInterval(run, CHECK_MS)
  })
  return () => { off(); stop() }
}
