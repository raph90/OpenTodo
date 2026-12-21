## MODIFIED Requirements

### Requirement: Skipped or failed today
The Habits screen, on a desktop and on a phone, SHALL list a habit whose day was skipped or failed today in its own folded **Skipped / Failed** group, after **Done today**, and not under its part of the day or under Done today. The group SHALL have Done today's header, with its count and fold, and its fold SHALL be kept for the session apart from Done today's. Each habit SHALL keep its row or card, with today's mark showing the skip's dash or the failure's cross, and its day menu SHALL take the mark back or change it. A habit skipped or failed on this device while the screen is open SHALL stay where it is until the screen opens again, as a habit kept on this device does; a habit skipped, failed or kept on another device and synced in SHALL move to its group at once. Taking the mark back SHALL return the habit to its part of the day when the screen opens again. The group SHALL be computed on the device from the habit's rows, offline too, and SHALL follow a skip or a failure synced from another device. When no habit was skipped or failed today, the group SHALL not be shown.

#### Scenario: Skipped before opening
- **WHEN** Run was skipped this morning and the Habits screen opens
- **THEN** Run is under the folded Skipped / Failed group, with a count of 1, and not under Done today or its part of the day

#### Scenario: Failed and kept
- **WHEN** Journal was failed today and Read was kept
- **THEN** Read is under Done today and Journal under Skipped / Failed, its mark a cross

#### Scenario: Skipped while looking
- **WHEN** the person skips Stretch from its row
- **THEN** Stretch stays in place until the screen opens again, when it is under Skipped / Failed

#### Scenario: Settled on another device
- **WHEN** the Habits screen is open on the phone and Read is kept on the desktop
- **THEN** once it syncs, Read leaves its part of the day for Done today on the phone

#### Scenario: Nothing skipped
- **WHEN** no habit was skipped or failed today
- **THEN** the screen shows no Skipped / Failed group
