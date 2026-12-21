## ADDED Requirements

### Requirement: Scheduling activities from the planning list
The planning list SHALL offer an **Activities** source listing the live activities by name. Dropping an activity on a time of Day, Week or Days, on a day of Month or Plan, or on a slot, and pressing s on one and placing it, SHALL create a new task named as the activity, due at that time or on that day, with the activity's estimate, linked to log the activity when completed; a drop on a slot SHALL also put the task in the slot. The activity itself SHALL NOT change. Each scheduling SHALL be one step with Undo.

#### Scenario: Schedule a walk
- **WHEN** the owner picks Activities in the planning list on Day and drags Walk onto 07:30
- **THEN** a task Walk is due today at 07:30, and completing it logs a serving of Walk

#### Scenario: Undo
- **WHEN** the owner presses Undo after scheduling Walk
- **THEN** the task is gone and Walk is as it was
