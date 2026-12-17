## ADDED Requirements
### Requirement: Activity log entries
Each activity addition in the app SHALL have a distinct history entry. The amount dialog SHALL accept an optional note. The activity page SHALL show logged amounts and notes by day. One-tap logging and Undo SHALL remain available.

#### Scenario: Activity log entries
- **WHEN** two runs are logged on one day and only the second has a note
- **THEN** both amounts contribute and the note stays with the second run.
