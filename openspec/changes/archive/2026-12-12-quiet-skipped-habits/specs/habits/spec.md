## ADDED Requirements

### Requirement: Quiet skipped habit days
Skipping a whole habit day SHALL silence its remaining reminders offline, including pending device notifications. Devices SHALL converge on the same schedule after syncing the skip.

#### Scenario: Skip before the first reminder
- **WHEN** a person skips today and immediately backgrounds the app
- **THEN** no reminder for today's habit fires and the next scheduled day keeps its reminders

#### Scenario: Skip between reminders
- **WHEN** a person skips the day after one reminder
- **THEN** all remaining times for that day stay quiet
