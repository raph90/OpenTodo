## ADDED Requirements

### Requirement: Search for measures to link
The habit editor SHALL show preset fields only for linked measures and offer a searchable picker for eligible, unlinked measures. Selecting or removing a measure SHALL change only the editor draft until saved.

#### Scenario: Choose from a large collection
- **WHEN** a person searches for a measure by part of its name and selects it
- **THEN** it appears once beside its optional preset, and already linked or automatic measures are not offered

### Requirement: Add an amount with optional linked readings
For an amount habit that asks how much, the check-in SHALL offer one form for the amount and its eligible linked readings on every addition. Linked readings SHALL be optional and independent of the amount and each other. Saving valid input SHALL record the addition and supplied readings with one Undo and no follow-up prompt. Cancel or invalid input SHALL write nothing. The form SHALL expose only authorized measures. Offline writes SHALL converge and replay without duplicating readings.

#### Scenario: Below target
- **WHEN** the person adds two toward a target of eight, fills one linked reading and leaves another blank
- **THEN** the habit gains two, only the entered reading is written, and Undo reverses both writes

#### Scenario: Authorization changed
- **WHEN** a linked measure is no longer eligible by the time the person submits its value
- **THEN** the submission does not write the amount or any reading

#### Scenario: Overdue outside the schedule
- **WHEN** a Monday habit is overdue and the person checks in on Wednesday
- **THEN** Wednesday carries the check-in, Monday remains unkept, and one Undo restores the previous state

### Requirement: Schedule reminders for the current habit day
For a habit with multiple instance times, the native shell SHALL use the stored firing times of those instances until the habit advances or the person skips today. Other reminders SHALL retain the upstream repeat rules.

#### Scenario: An earlier time passed today
- **WHEN** a habit has times of 10:00 and 15:00 and the shell publishes reminders at noon
- **THEN** it schedules today's 15:00 instance without also scheduling tomorrow's 10:00 instance

### Requirement: Extra check-ins use the logical day
An extra habit check-in before its next scheduled day SHALL record the current logical day, whether or not the habit is scheduled today. It SHALL preserve the upcoming occurrence and its due date. A full, tiny or amount-based check-in SHALL work offline and converge on the same day after sync. Undo SHALL reverse only that check-in. An explicit historical edit SHALL continue to use its selected date.

#### Scenario: Check in between Monday and Friday
- **WHEN** a Monday/Friday habit is next due Friday and the person checks in on Thursday
- **THEN** Thursday carries the check-in, Friday has no completion, and Undo removes Thursday's check-in without rescheduling Friday

#### Scenario: Edit last Monday on Thursday
- **WHEN** the person instead edits Monday in the history on Thursday
- **THEN** the change applies to Monday and neither Thursday nor Friday is marked done
