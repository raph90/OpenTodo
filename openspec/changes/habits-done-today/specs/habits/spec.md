# Spec Delta

## ADDED Requirements

### Requirement: Habits done today step aside
The Habits screen SHALL list a habit kept or kept in its tiny version today in a folded **Done today** group after the parts of the day, and Today's strip SHALL leave it out; a habit skipped or failed today SHALL be listed as "Skipped or failed today" specifies (OpenSpec change today-habit-deck). A habit kept, skipped or failed while the screen is open SHALL stay where it is until the screen opens again.

#### Scenario: Kept before opening
- **WHEN** Stretch was kept this morning and the Habits screen opens
- **THEN** Stretch is under the folded Done today group, not under its part of the day

#### Scenario: Kept while looking
- **WHEN** Read is checked in from Today's strip
- **THEN** its card stays, tinted, until Today opens again, when it is gone
