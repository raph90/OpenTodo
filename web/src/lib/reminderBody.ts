// The body of a reminder's system notification (OpenSpec `reminders` "The
// notification names the due", push-due-date D1): a habit's tiny version first
// (habits-home D5), else the due in a row's words; the service worker keeps its own copy.
import { instantToLocalDue, notificationDue } from './dates'
import { stripIsolates, t } from './i18n'
import type { Due, Task } from './types'

/** A habit's tiny version as the small step that still counts: "One page is enough". */
export function tinyText(task: Pick<Task, 'habit' | 'habit_tiny'>): string | null {
  const tiny = task.habit ? task.habit_tiny?.trim() : ''
  return tiny ? t('{tiny} is enough', { tiny: tiny.charAt(0).toUpperCase() + tiny.slice(1) }) : null
}

/**
 * The time a reminder names: the task's due, but for a habit the firing's own day and
 * time. A habit keeps one due time (Remind me at) and reminds again at its other times
 * of the day (habits "More reminder times a day"), so each of those names its own time (#3002).
 */
export function reminderDue(task: Pick<Task, 'habit' | 'due'>, fireAt: number): Due | null {
  return task.habit && task.due?.time ? instantToLocalDue(fireAt) : task.due ?? null
}

/**
 * The body as of display time. Native notifications scheduled ahead use their firing time as display time.
 * A notification is not laid out by the page, so it carries no direction isolates (arabic-rtl D5).
 */
export function reminderBody(task: Pick<Task, 'habit' | 'habit_tiny' | 'due'>, fireAt: number, displayAt = fireAt): string | null {
  const body = tinyText(task) ?? notificationDue(reminderDue(task, fireAt), displayAt)
  return body === null ? null : stripIsolates(body)
}
