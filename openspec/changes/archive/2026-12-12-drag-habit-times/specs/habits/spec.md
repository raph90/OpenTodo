## ADDED Requirements

### Requirement: Drag a timed habit in the calendar
An editor SHALL be able to drag a pending timed habit block within today in the Day or Week grid using a mouse or a touch long press. The grid SHALL preview the destination. The move SHALL work offline, preserve the reminder lead time and other scheduled times, and converge by syncing the day-specific change. Undo SHALL restore the old time and reminder.

#### Scenario: Several scheduled times
- **WHEN** an editor drags the 13:00 block to 16:30 with a ten-minute lead
- **THEN** today's 12:50 alert is replaced by 16:20 and the other blocks stay put

#### Scenario: One scheduled time
- **WHEN** an editor moves today's only block to 17:00 with reminders off
- **THEN** Calendar and Today show 17:00, no alert is added and the next day keeps the original time
