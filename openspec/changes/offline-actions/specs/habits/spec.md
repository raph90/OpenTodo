# Spec Delta

## ADDED Requirements

### Requirement: One viewer day for habit controls and progress
For a timed habit with a time zone, the board, Today strip, project marks and progress SHALL use the check control's local day, including the user's day start. Weekly and monthly targets SHALL count that day once. Offline views SHALL use local records. After sync, devices SHALL agree for the same viewer zone and day start, without moving stored occurrences.

#### Scenario: Sunday check-in
- **WHEN** a New York viewer checks in a habit due on 19 October 2026 at 01:00 UTC on Sunday 18 October, with weeks starting Monday
- **THEN** the board, Today strip and daily totals count Sunday as kept and the check-in counts towards the week ending Sunday, not the next week

#### Scenario: Monthly target
- **WHEN** a New York viewer checks in a habit due on 1 November 2026 at 01:00 UTC on 31 October
- **THEN** October gains a check-in and November does not

#### Scenario: Viewer changes zone on the same date
- **WHEN** the viewer checks in the 15 October 2026 01:00 UTC occurrence in New York on 14 October and switches to UTC while it is still 14 October
- **THEN** the project mark refreshes without a date change or data edit and agrees with the control that the 14th is not kept by that occurrence

### Requirement: Today's actions address the original habit occurrence
Today's note and uncheck SHALL address the occurrence that supplied the mark, even across daylight saving changes. The note SHALL show the viewer's date. An explicit history date SHALL retain its original meaning. Offline edits SHALL converge on that same record after sync without creating another completion.

#### Scenario: Spring clock change
- **WHEN** a daily habit due at 04:30 UTC is checked in on 7 March 2026 in New York for the 8 March occurrence and the series advances to 9 March
- **THEN** the 7th remains marked, the 8th gains no duplicate mark and unchecking the 7th restores the 8 March 04:30 UTC occurrence

#### Scenario: Edit today's note
- **WHEN** the New York viewer checks in the 15 October 2026 01:00 UTC occurrence on 14 October and opens “Note” for today
- **THEN** the dialog displays 14 October and saves to the existing 15 October occurrence without asking for another check-in

#### Scenario: Explicit history date
- **WHEN** a history action requests the stored 14 October record for that series
- **THEN** it opens that record, not the 15 October occurrence
