# Spec Delta

## ADDED Requirements

### Requirement: A habit row in a project's list
While Habits is on, a habit drawn as its habit row in a project's list SHALL open the habit's menu on a right-click or a long press: the check-in options its check button offers (Check in, the tiny version, Skip this day when due), Note… for today, Open, Move to… and Task actions…, which opens the task's own menu. A Ctrl/⌘-click or Shift-click on its title SHALL tick it into the list's selection as a task row's does; a plain click SHALL open the habit.

#### Scenario: Skip from a project
- **WHEN** the person right-clicks Stretch's row in the Health project and chooses Skip this day
- **THEN** today reads skipped for Stretch

#### Scenario: Select with the habits
- **WHEN** the person Ctrl-clicks Stretch's title in the Health project
- **THEN** Stretch is ticked in the selection, with the other selected rows
