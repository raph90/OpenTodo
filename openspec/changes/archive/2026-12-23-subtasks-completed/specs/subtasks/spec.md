## ADDED Requirements

### Requirement: Folded subtasks
A task's Subtasks, wherever they are listed (the task panel, the task page, the phone task page and a list row's details), SHALL list its open subtasks first in their order, and its completed subtasks after them, most recently completed first. The completed subtasks SHALL be hidden behind a "Show completed" control that gives their count and reads "Hide completed" while they are shown. When the task's subtasks are One at a time, the open subtasks that wait for an earlier step SHALL be hidden behind a "Show later" control that gives their count and reads "Hide later" while they are shown, dimmed and reading "After <step>" as before. Both controls SHALL be off by default, kept on the device and shared by its tabs, and SHALL change nothing that syncs. The heading's count, bar and percentage SHALL still count every subtask, and only open subtasks SHALL be moved by their handles.

#### Scenario: A completed subtask falls away
- **WHEN** "Renovate" has subtasks "Sand", "Prime" and "Paint" and the user completes "Sand"
- **THEN** the Subtasks list "Prime" and "Paint", then "Show completed 1"; choosing it lists "Sand" after "Paint", struck through, and the control reads "Hide completed"

#### Scenario: Later steps wait out of sight
- **WHEN** "Paint the doghouse" has Step 1, Step 2 and Step 3 One at a time
- **THEN** the Subtasks list Step 1 and "Show later 2"; choosing it lists Step 2 and Step 3 dimmed, each reading "After" the step before
