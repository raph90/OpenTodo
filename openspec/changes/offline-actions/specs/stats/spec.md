# Spec Delta

## ADDED Requirements

### Requirement: Undo in the Effects dialog
Removing an effect in “Effects” SHALL offer Undo inside the open dialog by keyboard and touch. The last removal SHALL remain undoable there while editing, independent of the global toast timer. Undo SHALL work offline and restore the same effect through synced edits that converge under the usual conflict rules.

#### Scenario: Keep editing after removal
- **WHEN** the owner removes an effect, waits past the global toast timeout and activates Undo by keyboard or touch
- **THEN** the effect returns once, other edits remain and the dialog stays open

#### Scenario: Measured stat outside the dialog
- **WHEN** the owner removes a holding action from a measured stat
- **THEN** the existing global Undo offer restores it without opening a dialog
