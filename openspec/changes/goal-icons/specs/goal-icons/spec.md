# Spec Delta

## Purpose

Help people recognise their personal goals by an optional icon beside the title.

## ADDED Requirements

### Requirement: Choose and display a goal icon

The web app SHALL let people choose, replace and clear a catalogue icon in the goal form by keyboard or pointer. The choice SHALL take effect on save, work offline and converge across the owner's devices by the same per-field last-writer rule as other goal edits. The icon SHALL decorate the title without changing its accessible name or replacing progress.

#### Scenario: Save a goal offline
- **WHEN** a person creates a goal offline with an icon
- **THEN** its title shows that icon in the active list, sidebar, goal page and any Today or Habits tracker, and retains it in the completed list

#### Scenario: Replace or cancel
- **WHEN** a person saves a replacement icon and then cancels a further edit
- **THEN** the saved replacement appears when they reopen the form

#### Scenario: Clear an icon
- **WHEN** a person clears the icon and saves
- **THEN** the title appears as it does for a goal that never had an icon

#### Scenario: Independent edits
- **WHEN** one device changes the icon offline and another changes only the title before they sync
- **THEN** both devices show the new title and the new icon after sync
