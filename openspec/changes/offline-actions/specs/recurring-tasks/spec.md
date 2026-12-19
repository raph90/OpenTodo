# Spec Delta

## ADDED Requirements

### Requirement: Checklist rollover in a selection
When completing a selection rolls a checklist forward with “Reopen subtasks when it repeats” on, reopening SHALL consider the result of all completions in that batch. Eligible descendants SHALL end open regardless of selection order. The batch and its single Undo SHALL work offline and converge after sync.

#### Scenario: Parent first or child first
- **WHEN** the owner completes a selection containing a weekly checklist and an open child in either order
- **THEN** the checklist advances once and the selected child and a previously completed eligible sibling are open
- **AND** one Undo restores the original date, open child and completed sibling

#### Scenario: No reopening
- **WHEN** the parent and open child are completed together with the option off or on the last occurrence
- **THEN** the child stays completed

#### Scenario: Excluded descendants
- **WHEN** the checklist also contains a trashed child and a child with its own recurrence
- **THEN** rollover leaves the trashed child alone and does not override the other child's own rule
