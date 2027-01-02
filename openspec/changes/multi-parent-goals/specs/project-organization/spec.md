## ADDED Requirements

### Requirement: Dates in subproject rows
In a parent project the row of each subproject SHALL show its own start date and deadline when present, including when nested. The row SHALL work offline and converge from synced project fields without changing navigation or counts.

#### Scenario: One or both dates
- **WHEN** a subproject has a start date, a deadline or both
- **THEN** the row identifies each available date without using a parent date

#### Scenario: Undated project
- **WHEN** neither date is set
- **THEN** the row has no date placeholder
