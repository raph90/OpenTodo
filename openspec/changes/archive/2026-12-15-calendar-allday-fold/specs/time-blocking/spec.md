## ADDED Requirements

### Requirement: Folding the all-day section
In Day and Week, at every width and with any pointer, a chevron in the hour gutter beside the section above the hour grid (its multi-day bars, all-day strips and unscheduled lanes) SHALL be a toggle that folds and shows that section. Folded, only the day header row SHALL remain, each day showing on that line the number of items the section holds for it (all-day events, deadlines, bars and unscheduled tasks) and nothing for a day with none, and the hour grid SHALL take the space it frees. A day's folded header SHALL remain that day's unscheduled lane drop target. The choice SHALL be kept on this device only, never synced, apply to Day and Week alike and survive reloads, offline included; without a choice the section SHALL be shown. While the selection is an item of the folded section (chosen from the keyboard, or a task just dropped there), the section SHALL show; it SHALL fold again when the selection leaves it, without changing the kept choice. The toggle SHALL be a button reachable with Tab that states whether the section is shown. Inside a shown section, the unscheduled lane SHALL fold on a touch screen or a narrow window as "Unscheduled lane on a touch screen" says.

#### Scenario: Fold a busy Week
- **WHEN** Tuesday holds nine unscheduled tasks in a desktop Week and the owner activates "all day"
- **THEN** the section is one row with "9" under Tuesday and nothing under the empty days, and the hour grid starts right below it

#### Scenario: Fold on a phone
- **WHEN** a Day on a phone shows two all-day events and an Unscheduled lane of five tasks, and the owner taps "all day"
- **THEN** the section is one row reading "7", and more of the hour grid shows

#### Scenario: Remembered on this device
- **WHEN** the owner folds the section in Week, reloads offline and opens Day
- **THEN** Day's section is folded too, and another device signed in to the same account still shows its section

#### Scenario: Dropping on the folded row
- **WHEN** a block is dragged from 10:00 onto Thursday's folded row
- **THEN** the task becomes unscheduled on Thursday, as a drop on its lane does; the section shows it while it is selected and folds again when the selection leaves it

#### Scenario: Selected from the keyboard
- **WHEN** the section is folded and the keyboard selection moves to an unscheduled task of the day
- **THEN** the section shows while that task is selected, and folds again when the selection leaves it

#### Scenario: Nothing changes until folded
- **WHEN** a device has never folded the section
- **THEN** Day and Week show it as before
