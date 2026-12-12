## ADDED Requirements

### Requirement: Habit task view during scope changes
After Open as a task, changing the occurrence scope on the same habit series SHALL keep the full task view.

#### Scenario: Switch between this occurrence and all occurrences
- **WHEN** a user opens a habit as a task and switches to This occurrence and back to All occurrences
- **THEN** the selected scope changes in place and the task page stays open
- **AND** opening another task uses that task's normal view

#### Scenario: Restore a task view
- **WHEN** a user reloads a habit opened explicitly as a task or uses Back to return to its task address
- **THEN** the same task view opens
