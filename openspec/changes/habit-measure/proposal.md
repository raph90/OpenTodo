# Proposal

## Why

A habit records *whether* it happened, and an amount habit records progress towards a daily goal ("8 glasses"), but nothing records *how much* a kept habit was: the pages read in bed, the kilometres run, the hours slept. Those numbers are what a goal like "read 100 pages a week on average" needs (the follow-up change `goal-average-metric` reads them). Today the person would have to log the same thing twice: check the habit, then type the number into the goal's metric history.

## What Changes

- **A Measure setting on a habit.** The habit form gets **Log a number at check-in** with a unit ("pages"). It is not offered together with a daily target, which already counts towards a daily goal. Stored as the additive series field `habit_measure` (bool) and the existing `habit_unit`.
- **One tap, then an optional number.** Checking in a measured habit keeps the day at once, exactly as today. The "How did it go?" line that already opens in place after a check-in (habit-notes) gains a number field named for the unit ("Pages") in front of the note. Enter saves the number, and the note if one was typed, in their own batch; Escape or leaving writes nothing. The check-in is never blocked on the number.
- **The number lives on the day's record.** A new additive field `habit_value` (a nullable number) on the occurrence record that a check-in writes. One value per day, last writer wins, so a number corrected on the laptop replaces the one typed on the phone. Taking back a check-in, clearing a day or Undo removes the record and so the number with it.
- **Past days.** The month history shows each kept day's number in place of its check, and the day's menu offers **Value and note…**: the day dialog gets a number field above the note (asking for the day's state first when it has no record, as Note does).
- **Tools and routes.** `log_habit` and `POST /api/v1/habits/{id}/log` accept `value` for a measured habit (logging the day done when it is not kept yet) and refuse it with 400 `invalid_input` naming `value` for any other habit. `list_habits`, `get_habit` and the habits routes report `measure`, the unit and each day's `value`. `create_tasks`, `update_tasks` and the New habit form accept `habit_measure` with `habit_unit`.

Out of scope:
- Goals reading habit values (`goal-average-metric`).
- Several values a day (a run in the morning and one at night): one number per day; a second entry replaces the first.
- A required number, a number on the tiny version's own terms, or a measure on an amount habit.
- Charts of a habit's values on its page (the goal page charts them in `goal-average-metric`).
- Duration input ("h:mm") for the value; the unit is free text and the value a decimal number.

ROADMAP: no row; extends Habits (`habits`) for the Goals space.

Nothing here is **BREAKING**: two additive task fields, two additive optional arguments on an existing route and tool, no new environment variable, no dependency.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `habits`: new requirements for measured habits, the number after a check-in, past-day values, and values in tools and routes.

## Impact

- **Op schema:** `task.habit_measure` (`kBool`) and `task.habit_value` (`kNullableNumber`) in `internal/sync/ops.go` `Schema`, neither content; regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`.
- **Server:** `internal/habits` (day view with `value`, a value-logging plan beside `PlanAmount`, `ErrNoMeasure`), `internal/agenttools/write_habits.go` (`log_habit` `value`; `habit_measure` in the task habit props), `internal/httpapi/habits.go` (log route `value`), read outputs in `internal/habits/view.go`.
- **Web:** `web/src/lib/types.ts` `Task`, `web/src/lib/habitActions.ts` (`setDayValue`), `web/src/app/habits/CheckInNote.tsx` (value field for a measured habit), `HabitForm.tsx` (Measure choice), `HabitPage.tsx` (values in the month history, Value in the day menu), `web/src/lib/habitRule.ts` / `HabitInput`.
- **Docs:** `docs/habits.md` ("Measure a habit"), `docs/api.md` habits log route, `docs/mcp.md` `log_habit`.
- **Size:** no dependency; well under 1 KB gzipped on the entry bundle (the habit screens are lazy).
