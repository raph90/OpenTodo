## MODIFIED Requirements

### Requirement: Timeline layout of a project
Every project SHALL offer a timeline layout beside list and board: one row per open task in list order, grouped under its sections with subtasks indented, a horizontal axis at one of five scales (Days, Weeks, Months, Quarters, Year) with a today line, sticky row labels, horizontal scrolling and `[`, `]` and `t` to move the visible range. With a mouse from 768 px, rows SHALL have the list's comfortable height with titles at body size; narrower screens and touch screens follow "Timeline on narrow screens". Section and "Unscheduled" headings SHALL be drawn as the list's group bars (sentence case, the name and the number of rows). The today line SHALL use the accent colour, with a "Today" mark on the axis above it, a week column SHALL be labelled with its date range, a month column with its short name (and the year in January and in the first column), a quarter as "Q1 2027" and a year by its number. The scale SHALL be chosen with a segmented control directly above the grid, kept on this device, and a bar SHALL be at least 20 px wide at any scale, leaving a middle to grab between its two resize handles. It SHALL render from local data, work offline, and update live as local or synced changes arrive.

#### Scenario: Open the timeline offline
- **WHEN** the device is offline and the user switches a project to its timeline
- **THEN** every open task of the project is listed in list order with its bar, and completing one on this device removes its row at once

#### Scenario: Remote change updates a bar
- **WHEN** another device moves a task's deadline and this device syncs
- **THEN** the bar's end moves without a reload

#### Scenario: Zoom
- **WHEN** the user switches the axis from days to weeks
- **THEN** each column is a week starting on the user's first day of the week, labelled with its range such as "20–26 Oct", and bars keep their dates

#### Scenario: Today mark
- **WHEN** the timeline shows a range that contains today
- **THEN** an accent line runs down today's column and the axis shows "Today" above it

#### Scenario: Sections as group bars
- **WHEN** a project's timeline has a "Kitchen" section with 4 dated tasks
- **THEN** the rows sit under a group bar reading "Kitchen" and "4", in sentence case

#### Scenario: A year at a glance
- **WHEN** the user chooses Year above the timeline
- **THEN** the axis shows one column per year, a one-day task is still a bar that can be grabbed, and nothing is written to the op log

### Requirement: Reschedule from the timeline
Dragging a bar SHALL shift every date the task has (start, due date keeping its time and zone, deadline) by the dragged number of days, one operation per field in one batch; dragging the left edge SHALL set the start and the right edge the deadline, creating the field when absent. Dragging an unscheduled row onto the axis SHALL set its due date. Each write SHALL apply locally first, queue offline and converge per field by last-writer-wins. The day a drag lands on SHALL snap to the scale: to the day in Days and Weeks, to the nearest start of a week in Months and Quarters, and to the nearest 1st or 15th of a month in Year; a dragged bar moves so that its start lands on a snapped day. While a drag runs, a dotted vertical line SHALL mark where the date would land and a label at its top SHALL name that date (a moved bar's new range). Viewers of a shared project SHALL not be able to drag.

#### Scenario: Shift a bar
- **WHEN** a task starting on the 3rd and due on the 10th at 09:00 is dragged two days to the right
- **THEN** it starts on the 5th and is due on the 12th at 09:00, and both changes reach other devices after sync

#### Scenario: Create a deadline by resizing
- **WHEN** the user drags the right edge of a one-day bar of a task due on the 10th to the 14th
- **THEN** the task keeps its due date and gains the deadline of the 14th

#### Scenario: Concurrent edits of different dates
- **WHEN** device A shifts a bar by two days while device B sets its deadline, both offline, and both sync
- **THEN** the start and due date come from A and the deadline from the write with the greater timestamp, because each is its own field

#### Scenario: Snap in Months
- **WHEN** the user in Months drags the right edge of a bar to Thursday 19 November in a week that starts on Sunday
- **THEN** a dotted line and the label "22 Nov" follow the drag, and on release the deadline is Sunday 22 November

#### Scenario: Snap in Year
- **WHEN** the user in Year drops an unscheduled task on 10 November
- **THEN** the task is due on 15 November

### Requirement: Keyboard on the timeline
`j` and `k` SHALL select rows, Enter SHALL open the selected task, Left and Right SHALL shift the selected task's dates by one day, Shift+Left and Shift+Right SHALL move its deadline (creating it from the due date when absent), and the scale control above the grid SHALL be reachable by Tab and moved with the arrow keys. No rescheduling SHALL require a pointer; the start is also editable from the detail panel.

#### Scenario: Shift with arrows offline
- **WHEN** the device is offline, a task due on the 10th is selected and the user presses Right three times
- **THEN** the task is due on the 13th at once and the change is uploaded on the next sync

#### Scenario: Deadline from the keyboard
- **WHEN** a task due on the 10th with no deadline is selected and the user presses Shift+Right
- **THEN** the task gains the deadline of the 11th and the bar extends

#### Scenario: Zoom from the display options
- **WHEN** the user chooses Weeks in the scale control above the timeline
- **THEN** the axis shows weeks, the choice is kept on this device, the display options hold no zoom, and nothing is written to the op log

### Requirement: Timeline on narrow screens
Below 768 px a task's row SHALL be its name on one line across the width of the grid with its bar under it, instead of a name column beside the grid: the name SHALL stay at the grid's left edge while the axis scrolls horizontally, and the grid SHALL have the timeline's whole width. The bar SHALL NOT repeat the name there. Such a row SHALL be at least 44 px tall, the whole row SHALL be the control that carries the task's name, and no two names SHALL share a touch area. From 768 px the names stay beside the grid, and on a touch screen a row there SHALL be at least 44 px tall.

On a touch screen a tap on a task's name SHALL open the task; with a mouse a click selects the row and a double click opens it, at every width. Bars SHALL remain draggable by touch — a press and hold arms the drag with held feedback and the movement after it drags, where a movement before the hold is a scroll — and a tap on a bar selects its row. Group bars, the today line and its mark, dependency arrows and the notes after bars SHALL be drawn as at wider widths, the arrows between the bars. The page SHALL not scroll horizontally as a whole.

No sentence about dragging or keys SHALL be printed between the toolbar and the grid on any device; dragging and the keys are in Help and the cheat sheet. A viewer who cannot change dates SHALL still read "You can view this project but not change dates." in the toolbar.

The layout is drawn from local data and writes nothing, so it is the same offline; opening a task and dragging a bar behave as "Reschedule from the timeline" states.

#### Scenario: Phone layout
- **WHEN** the timeline is opened at 360 px width with a task named "Kitchen cabinets and the counter top"
- **THEN** the whole name is on one line above the task's bar, it stays in view while the axis scrolls, about ten days of the axis are visible, and the layout check reports no horizontal overflow

#### Scenario: Rows fit a finger
- **WHEN** the timeline is opened on a phone with five unscheduled tasks in a row
- **THEN** each row is at least 44 px tall and no two names' touch areas overlap

#### Scenario: Tap a name
- **WHEN** a user on a phone taps a task's name on the timeline
- **THEN** the task opens

#### Scenario: Press, hold, then move drags a bar
- **WHEN** a user on a touch screen presses a bar, holds still past the hold interval and then moves
- **THEN** the bar drags with its usual feedback, and a movement before the hold elapsed only scrolled the view

#### Scenario: Touch screen from 768 px
- **WHEN** the timeline is opened on a 768 px wide touch screen
- **THEN** the names stay in their column beside the grid and each row is 44 px tall

#### Scenario: Hint without keys on a phone
- **WHEN** an editor opens the timeline on a phone or a computer
- **THEN** the scale control and the range controls are shown and no sentence about dragging bars or arrow keys

#### Scenario: Unchanged with a mouse
- **WHEN** the timeline is opened at 1280 px with a mouse
- **THEN** rows are 36 px with the names in a column beside the grid, and a click on a name selects its row

### Requirement: The range has visible controls
The timeline SHALL offer three buttons on the grid's top edge, over the corner where the task names' column meets the axis, named Earlier, Today and Later: Earlier and Later move the range by the step the keys `[` and `]` move it (one week in Days, four in Weeks, 13 weeks in Months, half a year in Quarters, a year in Year), and Today returns it to today. They SHALL be there on every device, so a device without a keyboard can move the range, and SHALL take no row of their own above the grid. The keys stay. Moving the range changes what is shown and writes nothing.

#### Scenario: Move the range on a phone
- **WHEN** a person taps Later in Days
- **THEN** the timeline starts one week later

#### Scenario: Back to today
- **WHEN** the range was moved and a person taps Today
- **THEN** the timeline shows today's range again

#### Scenario: Nothing between the quick add and the grid
- **WHEN** a project in the timeline layout is opened at 1280 px
- **THEN** the grid starts right under the quick add and the scale control, with Earlier, Today and Later on its top edge and no hint or range row above it
