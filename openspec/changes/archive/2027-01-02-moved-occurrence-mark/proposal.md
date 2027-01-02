## Why

An occurrence moved to another day is its own task (a record), and it looks exactly like the series. When last week's occurrence is moved to a day the series is also due, Today and the calendar show two identical rows, and nothing says which is which.

## What Changes

- A moved occurrence, a record whose due date is not its occurrence date, shows a tinted pill with the date it belongs to: "from Sat 26 Dec". It appears after the title on a list row (desktop and phone), on the calendar's date-only row and timed block, and in phone Week. The pill replaces the row's repeat icon for that record.
- Its accessible name says "moved from Saturday 26 December".
- The series and records still on their own date look as before.

## Capabilities

### New Capabilities

### Modified Capabilities

- `recurring-tasks`: a moved occurrence says the date it came from.

## Impact

- Web: a `MovedFrom` mark (`web/src/app/MovedFrom.tsx`) and `movedFrom()` in `web/src/lib/recurring.ts`; `TaskRow`, the calendar's `DayColumn` and `WeekAgenda` show it.
- `docs/interface-guide.md`: the pill is the one other pill of a row, beside label chips.
- No schema, sync or server change: `series_id`, `occurrence_date` and `due` are already on the record.
