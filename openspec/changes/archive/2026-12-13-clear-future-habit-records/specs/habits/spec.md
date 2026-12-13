## MODIFIED Requirements

### Requirement: Month history
The detail panel of a habit SHALL show a grid of one month's days, starting with the current month, navigable to other months with buttons and the keyboard. Each scheduled day SHALL read as done, tiny, skipped, missed (scheduled before the current occurrence, no record), pending or upcoming; unscheduled days are blank. Colours SHALL come from the design tokens, states SHALL also differ by glyph, and each day's state SHALL be exposed to assistive technology. The grid is local. While Habits is on, a scheduled day before the current occurrence, in the grid or in the thread, SHALL open Done, Tiny, Skipped and Clear: Done, Tiny and Skipped SHALL write that date's occurrence record (the derived id, `completed_at`, `skipped` and `tiny` as chosen) without moving the series, and Clear SHALL tombstone it so the day reads as missed; each SHALL work offline with one Undo and converge like any occurrence record. Dates before the series starts and future dates without records SHALL stay read-only. A saved future record SHALL offer only Clear in month history. Clearing it SHALL leave the next due date unchanged. Unmarked future dates SHALL NOT count as missed.

#### Scenario: October at a glance
- **WHEN** a habit with `every weekday` was done on every weekday of October up to the 13th except the 6th, which was skipped, and the user opens it on the 14th
- **THEN** the grid marks 1, 2, 5, 7–9, 12 and 13 as done, the 6th as skipped, weekends blank, the 14th as pending and the later weekdays as upcoming

#### Scenario: Previous month offline
- **WHEN** the device is offline and the user moves to September
- **THEN** September renders from the records already on the device, with no request

#### Scenario: Screen reader
- **WHEN** a screen reader user moves through the grid
- **THEN** each day is announced with its date and state, such as "6 October, skipped"

#### Scenario: Fill in a forgotten day
- **WHEN** Read is due today and yesterday was missed because the user forgot to tick it, and they choose Done on yesterday
- **THEN** yesterday shows as done, the streak and kept count it, the series is still due today, and one Undo clears it

#### Scenario: Clear a wrong tick
- **WHEN** the user chooses Clear on a day that was marked done by mistake
- **THEN** the day reads as missed, it leaves Completed, and the record is a tombstone in the export

#### Scenario: Edited on two devices
- **WHEN** device A marks the 9th as done and device B marks it as skipped, both offline, and both sync
- **THEN** every device holds one record for the 9th in the state written with the greater timestamp

#### Scenario: An open occurrence predates the next due date
- **WHEN** a fortnightly habit has an open occurrence on 10 January and is due 24 January while today is 13 December
- **THEN** 10 January is pending and can be cleared, 24 January stays scheduled and neither counts as missed

#### Scenario: An early check-in
- **WHEN** a person clears a future completion or skip and chooses Undo
- **THEN** the record returns and the current schedule is unchanged
