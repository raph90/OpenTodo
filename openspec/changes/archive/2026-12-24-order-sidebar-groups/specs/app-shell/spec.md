## MODIFIED Requirements
### Requirement: Habits and stats in every space
The Habits and stats group SHALL list Habits and Activities when enabled, and Stats, Goals and Measures when enabled. The group SHALL precede More in the sidebar and drawer. Each link SHALL open the named screen directly. Active goals SHALL stay accessible in the Goals context. The group SHALL hide when neither feature is enabled.

#### Scenario: Stats from Tasks
- **WHEN** the Habits and Goals spaces are on and the owner, on Today, chooses Stats under Habits and stats
- **THEN** the Stats tab opens, and Goals and Measures remain available

#### Scenario: Folded
- **WHEN** the owner folds Habits and stats and reloads
- **THEN** the group is folded

#### Scenario: Habits only
- **WHEN** the Habits space is on and the Goals space is off
- **THEN** Habits and stats lists Habits and Activities only, and the Habits space lists no Stats

#### Scenario: Measures from Notes
- **WHEN** Goals is enabled and a person selects Measures from the Notes sidebar or drawer
- **THEN** Measures opens directly without first visiting Stats
