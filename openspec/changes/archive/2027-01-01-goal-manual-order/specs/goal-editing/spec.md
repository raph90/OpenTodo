## MODIFIED Requirements

### Requirement: Fold subgoals on the Goals screen
On the Goals screen, a goal with open subgoals SHALL have a fold control at the start of its row, named "Subgoals of <name>", that hides or shows its subgoals without opening the goal. A goal without subgoals SHALL have none, but while any goal in the list has subgoals every row SHALL keep the fold's slot, so all titles start in one place.

- A goal SHALL be unfolded until the owner folds it.
- The fold SHALL be remembered on the device only, never written to the op log.

#### Scenario: Fold and come back
- **WHEN** the owner folds Health on the Goals screen and opens the screen again later
- **THEN** Run, Health's subgoal, is hidden, and another device still lists Run under Health

#### Scenario: No subgoals
- **WHEN** Solo has no subgoals
- **THEN** its row has no fold control

#### Scenario: Titles line up
- **WHEN** Health has subgoals and Solo has none
- **THEN** Solo's row keeps an empty slot where a fold would be, so its title starts where Health's does
