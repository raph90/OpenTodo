## ADDED Requirements

### Requirement: Time controls for activities
When Time tracking is on, each activity row SHALL offer Start or Stop separately from logging. Its page SHALL offer the same control, a time total, entry history and manual addition, editing and removal of time. Time changes SHALL work offline, converge like task time entries and never log amounts, trigger activity effects or check in a habit.

#### Scenario: Log independently
- **WHEN** someone starts timing a run, taps its row once to log 5 km and stops tracking
- **THEN** the distance is 5 km and only the timer controls changed the recorded time

#### Scenario: Add past time offline
- **WHEN** someone adds 30 minutes offline from an activity page and reconnects
- **THEN** the total grows by 30 minutes on both devices and no amount is logged
