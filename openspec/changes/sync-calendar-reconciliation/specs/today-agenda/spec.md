## MODIFIED Requirements

### Requirement: Shared hidden calendar events
Today SHALL offer separate actions to hide a calendar event across the account and to hide it from Today on this device. Both scopes SHALL support a single event and a repeating series, work offline, and offer Undo. Account hides SHALL apply across Today, Upcoming and the calendar and converge through the synced account preference. Device hides SHALL apply only to Today on that device and SHALL NOT write an account operation. Both filters SHALL apply whether Today shows the event in its agenda or among its tasks. Today's menu SHALL identify the scope of each restore action. Restoring one scope SHALL NOT change the other.

#### Scenario: Restore a hidden occurrence from Today
- **WHEN** a person restores one account-hidden occurrence from Today's menu and it is not hidden on this device
- **THEN** it returns across calendar views without revealing other hidden events

#### Scenario: Hide on the phone only
- **WHEN** a person chooses “Hide from Today on this device” for an event on their phone while offline
- **THEN** the event disappears from Today on the phone but remains on its calendar and stays visible on other devices after sync

#### Scenario: Restore account visibility while the device hide remains
- **WHEN** a person hides a series from Today on their phone, hides it across the account from Calendar, and then restores it for the account
- **THEN** Calendar shows the series again, but Today on that phone still omits it

#### Scenario: Restore this device while the account hide remains
- **WHEN** a person restores events hidden from Today on this device while one of them is also hidden for the account
- **THEN** the account-hidden event remains absent until restored for the account
