# Spec Delta

## ADDED Requirements

### Requirement: Habits and stats in every space
Habits, Activities and Stats SHALL each be one click away from the sidebar of every space they can be used in, without switching space first.

- The Tasks space SHALL show a **Habits and stats** group after More and before Favourites, listing Habits and Activities while the Habits space is on, and Stats while the Goals space is on. It SHALL fold like the other groups, open until folded, and remember that on the device. With both spaces off, or while finding in the sidebar, it SHALL not show.
- The Habits space SHALL list Stats after Habits and Activities while the Goals space is on.
- The Goals space SHALL list Habits and Activities after Stats, Goals and Measures while the Habits space is on.
- Each entry SHALL open the same screen its own space opens and SHALL be marked current there, and opening it SHALL show that screen's space as before.

#### Scenario: Stats from Tasks
- **WHEN** the Habits and Goals spaces are on and the owner, on Today, chooses Stats under Habits and stats
- **THEN** the Stats tab opens, and the sidebar lists Stats, Goals and Measures, then Habits and Activities

#### Scenario: Folded
- **WHEN** the owner folds Habits and stats and reloads
- **THEN** the group is folded

#### Scenario: Habits only
- **WHEN** the Habits space is on and the Goals space is off
- **THEN** Habits and stats lists Habits and Activities only, and the Habits space lists no Stats
