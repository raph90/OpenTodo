## ADDED Requirements

### Requirement: Find and edit task templates
The app SHALL put Templates first inside More beneath Views in the sidebar and drawer, removing the task template entry from the Projects add menu. Editing SHALL keep the template ID, saved date anchor and untouched properties. Saving SHALL update only the private template through offline operations. Cancel SHALL discard the draft.

#### Scenario: Edit for future copies
- **WHEN** a person chooses Edit, changes the title, estimate and nested steps and saves
- **THEN** Templates and Quick Add use the edited tree and existing tasks and copies stay unchanged

#### Scenario: Cancel an edit
- **WHEN** a person changes a step and cancels
- **THEN** the saved tree remains unchanged

#### Scenario: Concurrent change
- **WHEN** another device has changed or deleted the template since the editor opened
- **THEN** saving the stale draft fails without replacing the newer version
