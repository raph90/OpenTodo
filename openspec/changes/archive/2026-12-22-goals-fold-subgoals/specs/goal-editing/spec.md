# Spec Delta

## ADDED Requirements

### Requirement: Fold subgoals on the Goals screen
On the Goals screen, a goal with open subgoals SHALL have a fold control at the start of its row, named "Subgoals of <name>", that hides or shows its subgoals without opening the goal. A goal without subgoals SHALL have none.

- A goal SHALL be unfolded until the owner folds it.
- The fold SHALL be remembered on the device, and SHALL be the same one the Goals sidebar uses: a goal folded in either is folded in both.

#### Scenario: Fold and come back
- **WHEN** the owner folds Health on the Goals screen and opens the screen again later
- **THEN** Run, Health's subgoal, is hidden, and Health is folded in the Goals sidebar too

#### Scenario: No subgoals
- **WHEN** Solo has no subgoals
- **THEN** its row has no fold control
