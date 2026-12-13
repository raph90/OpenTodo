# Design

## Context

See proposal.md (Why). Current state:

- **Check-ins write an occurrence record**: a task row with the deterministic id `occurrenceId(seriesId, date)` carrying `completed_at`, `skipped`, `tiny` and the day's note (`web/src/lib/habitLog.ts`). Taking back or clearing a day deletes it (`planUncheck`, `planPastDay(..., 'clear')`).
- **Amount habits count in tallies**: `habit_tally` rows, one per (series, day, device), summed per day (`amountsOf`, `internal/habits.AmountsOf`). Each device writes only its own row; Set amount writes the device's own count as the exact amount minus the other devices' counts, never below zero (`ownForExact`). Clear zeroes every device's tally for the day.
- **The line after a check-in**: `checkInWithUndo` (`web/src/app/habits/habitUndo.ts`) calls `offerNote(seriesId, recordId)`; `CheckInNote.tsx` renders "How did it go?" under the row, card, ring or page that made the check-in, saving through `setDayNote(recordId, text)` in its own batch. On a touch screen it shows "Add a note" first.
- **Server**: `internal/habits` plans logs and amounts for `log_habit` and the log route; `view.go` builds the per-day output.

## Goals / Non-Goals

**Goals:**
- One number per kept day, editable from any device, removed with the check-in.
- No new entity, table, Dexie version, route or dependency.

**Non-Goals:**
- Several entries a day, summed. (Use an amount habit for that.)
- Changing amount habits.

## Decisions

### D1. The value is a field on the day's record, not a tally

`habit_value` (`kNullableNumber`) on the occurrence record. The record's id is deterministic per (series, day), so two devices converge on one value by last writer wins, and every path that removes a kept day (take back, Clear, Undo, a cleared day from the API) removes the value with no extra code.

- **Alternative: reuse `habit_tally`, as the amount habits do.** Rejected. Tallies are per device and summed, which is right for "add a glass" but wrong for "this day was 30 pages": correcting the phone's 32 to 30 on the laptop cannot go below the phone's count (`ownForExact`), and two devices logging the same evening would add up to 62. It would also need the take-back path to zero tallies for a second kind of habit.
- **Alternative: a goal metric entry written by the check-in.** Rejected in the design discussion: the number belongs to the habit, several goals can read it, and the habit page can show it.

**Data model impact:** two additive fields on `task`: `habit_measure` (series) and `habit_value` (record). Neither is content (like `habit_amount` and a tally's count). Absent means false / null. No Dexie version: neither is indexed. The record's existing write paths carry the field; export and own-import iterate the schema.

### D2. The number joins the "How did it go?" line

`CheckInNote` renders, for a measured habit, a number input (`inputMode="decimal"`, labelled with the unit, placeholder the unit capitalised) before the note input, in the same line and with the same rules: focus does not move, Tab or a tap reaches it, Enter saves, Escape or blur writes nothing. On a touch screen the number field is shown at once (a tap on it opens the numeric keypad), and the note keeps its "Add a note" button, so checking in stays one tap and logging pages is one more tap plus typing. Saving goes through a new `setDayValue(recordId, value, note?)` in `habitActions.ts`: one batch, one Undo, the check-in untouched.

- **Alternative: a separate popover or dialog after the check-in.** Rejected: the line already exists on every surface that checks in (Habits screen rows and board, Today strip, phone ring, habit page), and a second prompt would compete with it.
- **Alternative: open the number field focused.** Rejected: habit-notes chose not to move focus for keyboard users running down a list, and opening the keypad on every tap would break "one tap" on phones.

### D3. Past days through the day menu

The month history renders a kept day's value in place of its check glyph (tabular numbers) and adds it to the day's name. The day menu's **Note…** reads **Value and note…** for a measured habit, and the day dialog (`DayNoteDialog`) shows a number field above the note (Enter or leaving it saves, empty clears). One menu item instead of two; the dialog already asks for the day's state first when it has no record.

### D4. Server: `value` on the log route and `log_habit`

`internal/habits` gains `PlanValue(id, row, tasks, date, value, state, now, today)` returning the record write (logging the day done when it has no record) and `ErrNoMeasure`. `log_habit` and the route accept `value` alongside the existing exclusivity checks (`value` with `amount`/`set_amount`, or with skipped/clear, is refused). `view.go` adds `measure` to a habit and `value` to a day. `habit_measure` joins the habit task props with a check against `habit_amount > 0`.

### D5. Measure and the other habit kinds

"Log a number at check-in" is a switch in the habit form, hidden while the habit has a daily target, and hiding the daily target while it is on. It combines with daily, weekday and times-per-week habits. For a habit with several times a day the value sits on the day's record, written once the day is kept, as notes are.

### Interface budget

No new chrome on lists: the number field appears only in the line that already opens after a check-in. The form gains one switch and a unit field. No new shortcut, scroll region or sidebar destination.

## Risks / Trade-offs

- **[One value per day surprises someone who reads twice a day]** → The field shows the current value when the line reopens, so a second check-in edits rather than silently replaces; summed counts remain the amount habit's job. Documented in `docs/habits.md`.
- **[Older server refuses `habit_measure`/`habit_value`]** → As for every additive field; client and server ship in one binary.
- **[A record without completion carries a value]** → `setDayValue` only targets a live, completed record; the API plans a check-in first.

**Size:** no dependency; container image and runtime memory unchanged beyond the embedded bundle.

## Migration Plan

None: additive fields. Rollback is the previous binary; stored ops stay inert.
