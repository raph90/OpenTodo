## Why

A task with both a stored part of the day and a due time was placed by its part. A Morning habit dragged to 14:00 on the calendar kept its Morning part, so Today still listed it in the morning. The owner wants the part derived from the time.

## What Changes

- A due time gives a task's part of the day (before 12:00 Morning, 12:00 to 17:59 Afternoon, from 18:00 This Evening), over a stored part or the evening flag. The stored part places only untimed tasks.
- Setting a part on a timed task (Shift+E, a heading drop, a line in another part, the Day part menu, palette commands) also drops its due time, keeping the date, as the Do on row already does. Undo restores the time.
- Writers outside the web app (REST, MCP, CLI, rules) keep writing the part alone; on a timed task the time still places it.

## Impact

- `web/src/lib/dayParts.ts` (`placedPart`, new `partPatch`), `dayLists.ts` (due order), `dayTimeline.ts` (Today's timeline), `undoActions.ts` and `viewOrderMove.ts` (part writers).
- No data migration: a record holding both reads by its time at once.
