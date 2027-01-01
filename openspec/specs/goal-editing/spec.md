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

### Requirement: Goals list rows
The Goals screen SHALL list open goals as flat rows at least 44 px tall, like Activities rows, each on one line: its title and dates, then its pace, plan score, percent and the week's trend. Completed goals SHALL use rows of the same height.

- Below 36rem of list width the dates SHALL step aside; below 30rem the pace and plan score SHALL too. The title, percent and trend SHALL always show.
- The widths SHALL be the list's own, not the window's, so a narrow pane gets the narrow row.

#### Scenario: A wide list
- **WHEN** the Goals list is 40rem wide and Run has a plan
- **THEN** Run's row shows its title and dates, its pace, its plan score, its percent and its trend on one line

#### Scenario: A narrow list
- **WHEN** the Goals list is 25rem wide
- **THEN** each row shows only its title, percent and trend

### Requirement: Open a Breakdown item
On a goal's page, each item of the Breakdown SHALL be named by a button that opens what it is: a sub-goal its goal page, a habit its habit page, a project or label its list, and a task the task itself. The goal's own number SHALL open the measure, stat, habit or activities it reads; a number entered on the goal itself SHALL stay plain text, its history being on the same page.

#### Scenario: Open a sub-goal
- **WHEN** "Fitness" has the sub-goal "Run" and the owner chooses "Run" in Fitness's Breakdown
- **THEN** Run's goal page opens

#### Scenario: Open the measure a goal reads
- **WHEN** "Lighter" reads the measure "Body weight" and the owner chooses "Body weight" in its Breakdown
- **THEN** the measure's page opens
