## Context

Quick add links a task to an activity when the line has `&name` (fork: plan-activities): the parse yields `activity_id`, and `createTask` writes the task-to-activity effect. The quick-add sheet already opens with context from a board column (`QuickAddSheetRequest`) and already shows a set chip it did not parse: the list's day (`impliedDue`), whose × drops it for this task.

## Decisions

**D1. The activity travels with the request, not as text.** `QuickAddSheetRequest` gains an optional `activity: { id, name }`; its project and section become optional. Prefilling `&name` would not survive names with spaces or names another activity starts with.

**D2. A set chip, like the list's day.** The sheet passes `impliedActivity` to QuickAdd, which shows it in the sheet bar as a set activity chip with a × ("Don't link to {name}"), unless the line itself names an activity with `&`. On add, a line without `activity_id` takes the chip's activity; the × drops it until the task is added or the sheet closes.

**D3. No date.** The Activities route sets no due, so the sheet opens undated; nothing new is needed for it.

**D4. Place in the row.** The calendar button stands before the +, so the + stays the row's last control (activities-table). The actions column widens by one button.

## Risks

A request now may carry no project: `withListDefaults` and the sheet's section line read the project fields only when present.
