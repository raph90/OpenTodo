## ADDED Requirements

### Requirement: Plans include subgoal items
Every parent plan SHALL show each planned task, habit check-in and activity from descendant goals once and count it once in its plan score, even across multiple paths or direct assignments. The Plan tab SHALL count a task once overall. Completion SHALL update the original. Removing an inherited assignment SHALL require acting on its source plan. Views SHALL work offline and converge as tasks and relationships sync without writing extra assignments.

#### Scenario: Shared run
- **WHEN** Run appears under Fitness and Race, both under Health, and a run is planned
- **THEN** each plan shows it once and checking it off in Health updates all four plans

#### Scenario: Unlink a branch
- **WHEN** Race stops including Run
- **THEN** the item disappears from Race unless otherwise linked, and stays on the other plans
