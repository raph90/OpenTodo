## ADDED Requirements

### Requirement: Activities linked to habits
A person SHALL be able to link a habit privately to an activity. Meeting the full goal for a day SHALL log one usual serving on that day, not one per step or reminder. Partial, skipped and failed days SHALL NOT count. Taking back completion or using Undo SHALL remove only the generated log. Linking SHALL NOT backfill earlier days.

Each link SHALL offer “Also check in this habit”, off by default. When enabled, a direct or task-generated activity log SHALL complete the whole habit on the log date without producing another log. Undo SHALL restore the previous progress. Logging again SHALL preserve completed days and all independent entries.

Links and check-ins SHALL work offline. Devices SHALL converge on the same link settings and one generated entry per full day per link, even when the last steps sync from different devices. Web and Go writes SHALL respect the caller’s existing permissions and never expose private links to collaborators.

#### Scenario: Finish a day across devices
- **WHEN** two offline devices each record one of the two required check-ins and sync
- **THEN** the completed day adds one usual serving on both devices

#### Scenario: Complete the whole day from a log
- **WHEN** a person enables the option and logs yesterday’s activity with one of three steps already done yesterday
- **THEN** all three steps are done yesterday, only the direct amount is logged and Undo restores one step

#### Scenario: No reverse action by default
- **WHEN** the person logs an activity with a new link
- **THEN** the habit stays unchanged until the person opts in and logs again

#### Scenario: Correct a day
- **WHEN** a person reduces a completed amount below its goal after logging the activity separately
- **THEN** the generated serving disappears and the separate log remains
