## ADDED Requirements

### Requirement: Done today progress matches completed task rows
The phone Today progress tile and header ring, including the native Today view, SHALL count completions eligible for the Done today task group on the configured logical day. The count SHALL be independent of whether the group is visible or open.

#### Scenario: Two tasks and two habits completed
- **WHEN** two tasks are completed and two habits are checked in during the logical day with Habits enabled and no open tasks due today
- **THEN** the tile reads 2/2 and the habit check-ins appear in habit progress
