## ADDED Requirements

### Requirement: Fold separate calendar events
Today and each Upcoming day SHALL group separate events under a foldable "Calendar" heading. Timed events SHALL appear among tasks only in "Time of day" grouping when inline display is enabled. Other visible events SHALL appear once in the separate group. No empty heading SHALL appear. Folding SHALL be keyboard accessible, work offline and stay local to the device. Event visibility and order SHALL follow the existing cache and synced settings.

#### Scenario: Time of day
- **WHEN** timed events appear inline and there is also an all-day event
- **THEN** Calendar contains only the all-day event and folding it leaves timed entries and tasks alone

#### Scenario: Other grouping
- **WHEN** a user changes to another grouping
- **THEN** timed events move under Calendar without duplicates

#### Scenario: Two dates
- **WHEN** a user folds Thursday's Calendar in Upcoming
- **THEN** Friday stays unchanged and Thursday's tasks and count are unchanged
