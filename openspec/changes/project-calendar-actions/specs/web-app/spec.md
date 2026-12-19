## ADDED Requirements

### Requirement: Task destinations while the page stays open
On desktop and phone, the task menu SHALL follow locally accessible destinations across workspaces offline and as sync converges. Project editing SHALL remain scoped to the current workspace. Returning to the source project SHALL dismiss menu history before leaving the task.

#### Scenario: Move during sync
- **WHEN** sync moves the open task to an accessible cached project in another workspace
- **THEN** Open project leads there without adding that project to the current workspace's picker

#### Scenario: Unavailable parent
- **WHEN** the parent is missing or deleted while the task is open
- **THEN** Open parent task is absent

#### Scenario: Return from a touch menu
- **WHEN** a phone menu adds a history entry and the person chooses Open project from a task opened there
- **THEN** the project appears and Back does not reopen the task

### Requirement: Calendar selection without a task
Day and Week SHALL keep the current task panel unchanged when selection moves to a slot or event. Habit placements SHALL select their series. Selection works offline, writes nothing and uses local rows as sync converges.

#### Scenario: Non-task selection
- **WHEN** the person selects a slot or uses the keyboard to reach an event with a task open
- **THEN** the panel still shows the same task
