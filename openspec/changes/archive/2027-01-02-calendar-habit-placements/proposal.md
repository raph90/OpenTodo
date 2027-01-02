## Why

A habit done several times a day with no set times, such as Drink water (3 glasses, one at a time), can be placed on the calendar only once a day: dragged from today's top row onto a time, the row becomes that block and leaves the row. To plan the day's three glasses the owner has to give the habit set times in its form, which turns it into a different kind of habit.

## What Changes

- An amount habit with no set times can be placed on today as many times as its daily goal takes steps (3 for a goal of 3 in steps of 1): its one row stays in today's top row until every placement is made, and each drag from it adds a block at the time dropped.
- Each placed block moves again on its own, today only, as a placed habit's block does now.
- The card on Today lifts while a placement is left, and places the next one, as it does for a habit with instances.
- A habit that needs one placement a day keeps today's behavior: its row becomes its block.

## Capabilities

### New Capabilities

### Modified Capabilities
- `habits`: an added requirement, "Placing an amount habit several times a day".

## Impact

- `web/src/lib/habitInstances.ts` (`placeTarget`, `placeCount`, the placement keys), `web/src/lib/habitInstanceActions.ts` (`placeHabit` takes the placement to move), `web/src/app/calendar/projections.tsx` (the row that stays, a block per placement), `web/src/lib/calendarDays.ts` and `DayColumn.tsx` (a block per placement), `web/src/app/CalendarView.tsx` (the drop).
- No op schema change: each placement is a `habit_instance` record keyed by the placement (`""`, then `"#2"`, `"#3"` …) in its `time`, which is free text; the first placement is the record written today, so a client without this change still shows the first.
- The server and its reminders are unchanged: a habit without set times has no instance reminders.
