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
