# goal-editing Specification

## Purpose

Keep a goal's title readable and preserve the choices made when editing an existing goal.

## Requirements

### Requirement: Phone titles with icons
The goal page SHALL show the icon separately from the text heading.

#### Scenario: A long goal title scrolls off screen
- **WHEN** a phone displays a goal with an icon and a long title
- **THEN** the heading wraps as it does without an icon and the sticky bar shows the title after scrolling

### Requirement: Explicit goal edits
The form SHALL save explicit choices offline and leave unrelated fields out of the write.
Changes SHALL converge through the normal field-level sync after reconnection.

#### Scenario: Leave a measure with a changed unit
- **WHEN** a measure's unit has changed and an Average goal switches from Values to Activities or Habit
- **THEN** reopening the saved goal shows the submitted unit even when it matched the opening draft
- **AND** editing only the title does not revert a unit synced in the meantime

#### Scenario: Set an existing start date for the first time
- **WHEN** an existing goal has no start date
- **THEN** the field opens blank, changing only the icon leaves it blank, and choosing today persists today
- **AND** a new goal still defaults to today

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
