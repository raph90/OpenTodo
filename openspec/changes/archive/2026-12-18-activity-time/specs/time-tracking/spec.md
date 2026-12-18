## ADDED Requirements

### Requirement: Activity time entries
An activity SHALL share the user's one running timer with tasks. Its entries SHALL follow the same offline repair, sync, reporting and export rules as task entries. Opening its running indicator SHALL open the activity page. Deleting the activity SHALL stop its timer without deleting past time.

#### Scenario: Switch to an activity
- **WHEN** someone starts timing an activity offline while tracking a task
- **THEN** the task stops at that instant and the activity runs alone after sync

#### Scenario: Return to the activity
- **WHEN** someone opens the running activity from the phone or desktop indicator
- **THEN** its activity page opens with Stop available

#### Scenario: Restore a deleted activity
- **WHEN** someone deletes a running activity and restores it
- **THEN** its time history returns without restarting the timer
