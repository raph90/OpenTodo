## ADDED Requirements
### Requirement: Editing activity entries
The owner SHALL be able to edit an entry’s amount, date and note or remove the entry with Undo. Changes SHALL update daily totals and the effects derived from them.

#### Scenario: Editing activity entries
- **WHEN** one of two runs moves to yesterday and its distance changes
- **THEN** the other remains intact and Undo restores the original run and both totals.
