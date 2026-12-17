## ADDED Requirements

### Requirement: Edit a goal's own entries in place
People SHALL be able to edit the date, value and note of a goal's own manual entry inline. Escape SHALL discard an unsubmitted edit. Saving offline SHALL update only fields changed by the editor so edits to other fields converge. Shared readings SHALL be managed at their source, not changed or deleted from the consuming goal.

#### Scenario: Concurrent correction
- **WHEN** one device changes an entry's note while another changes its value
- **THEN** both changes survive sync and the same entry remains in the history

#### Scenario: Exit without writing
- **WHEN** the person changes the date and presses Escape before submitting
- **THEN** the editor closes and the original date remains

#### Scenario: Reading used by several goals
- **WHEN** a goal displays a shared reading
- **THEN** it offers no inline mutation of that reading and leaves its history intact
