## ADDED Requirements

### Requirement: Calendar events in search
While calendar events are shown on the device, Search SHALL list the calendar events cached on the device whose title, location or calendar name matches, under **Events**, each series once: at its next occurrence from today or, when none is left, its last. Events of a calendar hidden in the current workspace and events without a title SHALL NOT be listed. Each SHALL show its day, its time (or All day) and its calendar. Picking one SHALL open its day in the Calendar's Day view with its details open. Opening Search SHALL refresh the device's cached events to the server's window (30 days back, a year ahead) when the cache lies within it, never replacing a stretch the Calendar holds outside it; the text typed SHALL never be sent.

#### Scenario: A weekly meeting
- **WHEN** "Standup" repeats every Monday and the user types `standup` on a Friday
- **THEN** one "Standup" is listed, on the coming Monday, with its time and calendar

#### Scenario: Open an event
- **WHEN** the user picks "Dentist" on 4 March
- **THEN** the Day view of 4 March opens with Dentist's details

#### Scenario: A hidden calendar
- **WHEN** the calendar "Family" is hidden in this workspace
- **THEN** none of its events are listed
