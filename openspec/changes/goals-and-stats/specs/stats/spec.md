# Spec Delta

## ADDED Requirements

### Requirement: Stats first in the space

The space SHALL present Stats, Goals and Measures in that order on desktop and phone. Without an explicit destination it SHALL open the last tab selected on this device, defaulting to Stats. The choice SHALL work offline and never sync across devices.

#### Scenario: First visit
- **WHEN** the owner opens the space with no valid tab saved
- **THEN** Stats is selected, even with no stats

#### Scenario: Saved Goals tab
- **WHEN** the owner returns after selecting Goals on this device
- **THEN** Goals opens instead of Stats

#### Scenario: Explicit destination
- **WHEN** the owner opens a direct Measures link with Stats saved
- **THEN** Measures opens

#### Scenario: Return to an earlier tab
- **WHEN** the owner chooses Measures from Goals and goes Back
- **THEN** Goals opens, but a new visit opens Measures

#### Scenario: Open the list without selecting a tab
- **WHEN** the owner follows a tracker link, returns from a missing goal or deletes a goal
- **THEN** the remaining goals appear without changing the saved tab

#### Scenario: Storage unavailable
- **WHEN** the owner selects Goals while device storage refuses writes
- **THEN** Goals opens and remains the choice for this session
