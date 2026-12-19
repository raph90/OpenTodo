# Spec Delta

## ADDED Requirements

### Requirement: Direct activity logs share one daily fill
With “Also check in this habit” enabled, direct additions offline SHALL each keep their activity entry. After sync in either order, all devices SHALL count the missing amount towards the linked habit's goal only once per day. Manual increments SHALL stay independent. Undo SHALL remove only the chosen log and reverse its fill only when no other contribution still supports it.

#### Scenario: Two offline additions
- **WHEN** two devices start with one of three steps recorded manually and each logs the activity offline for that day
- **THEN** each sees three steps immediately and both converge on two logs and three steps, not five, even after replay

#### Scenario: Undo one addition after sync
- **WHEN** the owner undoes one of those additions after sync
- **THEN** the other entry remains and the habit still shows three steps

#### Scenario: Independent progress is not capped
- **WHEN** a direct addition fills the two remaining steps, the owner manually adds another step and then undoes the direct addition
- **THEN** the total reaches four before Undo and both manual steps remain afterwards
