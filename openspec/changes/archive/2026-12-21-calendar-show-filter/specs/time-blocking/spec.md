## ADDED Requirements

### Requirement: Show menu on the calendar grid
Day, Week and Days SHALL offer a **Show** menu beside the Calendars menu, with a checkbox for each of **Tasks**, **Repeating items**, **Habits**, **Calendar events**, **Slots** and **Frames**, all checked by default; below 768 px they SHALL be items of the page's menu. A habit SHALL include its check-ins, placements and projected occurrences; a repeating item SHALL be a repeating task that is not a habit, its occurrences and its projected occurrences; a task SHALL be any other task. Calendar events SHALL be the "Show calendar events" switch and SHALL be listed only while a calendar is connected. Unchecking a kind SHALL remove its blocks, lane rows and bands from the grid at once; unchecking Slots SHALL draw no slot, and a slot's tasks SHALL then show as the date's other tasks do. The choices SHALL be kept on the device and never synced. The button SHALL read as on while anything is hidden.

#### Scenario: Hide habits and repeating items
- **WHEN** the owner unchecks Habits and Repeating items on Week
- **THEN** Gym and its projected days, and the weekly Bins, leave the grid, and one-off tasks, events, slots and frames stay

#### Scenario: Hide slots
- **WHEN** the owner unchecks Slots
- **THEN** the Admin slot is gone and its task File receipts shows in the day's lane
