## ADDED Requirements

### Requirement: Start focus from a native row's menu
A native list row's menu (Today and the `list` view, on iOS and Android) SHALL offer Start focus for an open task the person may edit, while Focus is on for the task's workspace. It SHALL send the `task` intent with the action `focus` and the task's id, which SHALL start focus on that task as the web menus' Start focus does and open the web Focus screen; the native list SHALL step aside for it as for any route it does not draw. The web app SHALL answer `focus` for more than one task, or for a completed or unknown task, as `invalid` or `not-found`, and an older web app SHALL answer it `invalid`.

#### Scenario: From the hold menu
- **WHEN** the person long-presses "Write the report" in the native Today list and chooses Start focus
- **THEN** a focus session starts on "Write the report" and the Focus screen shows it

#### Scenario: Focus off
- **WHEN** Focus is off for the workspace of a task
- **THEN** that task's row menu has no Start focus

#### Scenario: A completed task
- **WHEN** the person long-presses a completed task
- **THEN** its menu has no Start focus
