## ADDED Requirements

### Requirement: Goals in search
While Goals is on, the palette's Search mode SHALL list the user's goals under **Goals**, matched by title from local data only: open goals first, then done ones marked completed. A sub-goal SHALL show its parent goals, each it is linked under, by name, as secondary text. Picking a goal SHALL open its page. While Goals is off no goal SHALL be listed, and a deleted goal never.

#### Scenario: Open a goal
- **WHEN** Goals is on and the user presses Cmd+K, types "squat" and picks "Reach 90kg squat" under Goals
- **THEN** the goal's page opens

#### Scenario: A sub-goal names its parent
- **WHEN** "Reach 90kg squat" is a sub-goal of "Get fit" and the user types "squat"
- **THEN** its result shows "Get fit" as secondary text

#### Scenario: Goals off
- **WHEN** Goals is off and the user types "squat"
- **THEN** no goal is listed
