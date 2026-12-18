## ADDED Requirements

### Requirement: Find a stat rule's source by name

The stat rule editor SHALL let the owner search eligible sources by name offline, distinguish their kinds, and select a match with the keyboard or pointer. Searching or selecting SHALL NOT add a rule. “Add” SHALL save the chosen kind and ID through the existing effect or hold operation, with unchanged validation and sync behavior.

#### Scenario: Find a task in a long list
- **WHEN** the owner types “renewal” among hundreds of tasks, moves to “Review insurance renewal” with an arrow key, and presses Enter
- **THEN** the editor shows that task as the choice without submitting the form
- **AND** adding the rule with valid points uses that task's ID

#### Scenario: Dismiss without replacing the choice
- **WHEN** the owner reopens the picker, types a query with no matches and presses Escape
- **THEN** the previous choice remains and the editor adds no rule

#### Scenario: Search for a hold
- **WHEN** the owner searches while adding a hold
- **THEN** measures are not offered and adding an eligible source requires no points
