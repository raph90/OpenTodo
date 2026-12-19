## ADDED Requirements

### Requirement: Task page destinations
On desktop and phone, “Task actions” on a task page SHALL offer “Open project” and “Open parent task” together, each with the destination name, only for destinations available locally and not deleted. These actions SHALL work offline and for viewers, without changing the task or replacing its property editors. The destinations SHALL follow the current local relationships as edits converge through sync.

#### Scenario: Project from another list
- **WHEN** a person opens a task in “Home” from Today on a phone and chooses “Open project”
- **THEN** “Home” opens without showing a move picker

#### Scenario: Immediate parent
- **WHEN** a viewer opens “Task actions” for a subtask under “Pack” in “Trip” on desktop
- **THEN** the menu names both “Trip” and “Pack”, and “Open parent task” opens “Pack” with browser Back leading to the subtask

#### Scenario: No destination
- **WHEN** a task has no project and its parent is missing or deleted
- **THEN** the menu offers neither destination
