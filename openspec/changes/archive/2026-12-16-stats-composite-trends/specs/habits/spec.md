## ADDED Requirements

### Requirement: A habit's rate trend
A habit's page SHALL show its rate over the last 4 weeks beside its rate over the 4 weeks before, in one line: "3.1 a week, up from 2.0".
- The rate SHALL be the number of days kept per week, counting the same done and tiny days as the habit number `rate`. Measure pickers continue to show the percentage of due days kept.
- With less than 4 weeks of history before, only the current rate SHALL show.

The line SHALL be computed on the device from the series and its records, offline included. Every device with the same rows SHALL show the same values.

#### Scenario: Gym picking up
- **WHEN** Gym was done 8 times in the 4 weeks before and 12 times in the last 4 weeks
- **THEN** its page reads "3 a week, up from 2"

#### Scenario: A new habit
- **WHEN** a habit was made 10 days ago
- **THEN** its page shows its rate with no comparison
