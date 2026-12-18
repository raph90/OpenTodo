## MODIFIED Requirements

### Requirement: Saved view entity
A saved view SHALL have a name, a query string in the filter grammar, a kind (`list` or `dashboard`), a grouping, a sort field and direction, a pinned flag, a position, a colour, for dashboards an ordered list of panel references, for list views an optional on-drop rule (see "On-drop rule") and display options (a layout, `list` or `board`; whether completed matches are listed; the row properties it hides; see "Display panel"), creation time, optional deletion time and an additive `workspace_id` (absent or null means the default workspace). Views SHALL be edited as operations applied locally first so they work offline and SHALL converge under per-field last-writer-wins; the on-drop rule is one field and converges as a whole. Unrecognised option values received by sync SHALL fall back to defaults without being rewritten (an unknown layout reads as `list`, an unknown hidden property is ignored), a view written before the display options existed SHALL read as the list layout with completed matches hidden and every property shown, and a rule key a client does not know SHALL be kept in the row and ignored. A view SHALL be listed, pinned and evaluated within its workspace only: its query matches the tasks of that workspace, and a dashboard's panels that name views of another workspace are shown as unavailable.

#### Scenario: Save offline, appears elsewhere after sync
- **WHEN** the device is offline and the user saves the query `@work & due <= tomorrow & p1` as "Work tomorrow"
- **THEN** the view is available immediately on this device in the current workspace and appears on other devices after the network returns

#### Scenario: Concurrent edits to different options
- **WHEN** device A changes a view's grouping offline while device B changes its sort offline, and both sync
- **THEN** every device shows the new grouping and the new sort

#### Scenario: Concurrent edits to one rule
- **WHEN** device A sets a column's rule to "priority 1" offline while device B sets the same column's rule to "add label errand" offline, and both sync
- **THEN** every device shows the rule written with the greater timestamp, whole, and the other rule is absent on every device

#### Scenario: Older client receives a rule
- **WHEN** a device running a client without on-drop rules syncs a view carrying one
- **THEN** it shows the view as before, keeps the field in its data, and a later edit of the view's name from that device does not remove the rule

#### Scenario: Evaluated in its workspace
- **WHEN** "Personal" and "Work" each have a task with priority 1 due tomorrow and the user opens the view "p1 & due <= tomorrow" saved in Work
- **THEN** only Work's task is listed

#### Scenario: Opened from another workspace
- **WHEN** the user is in "Personal" and opens a Work view from the palette
- **THEN** the device switches to Work and the view is shown with Work's tasks

#### Scenario: Display options converge
- **WHEN** device A switches "Waiting" to the board layout offline while device B hides the estimate on its rows offline, and both sync
- **THEN** every device shows "Waiting" as a board whose cards leave out the estimate

#### Scenario: View from before display options
- **WHEN** a device opens a view whose row has no layout, completed or hidden-properties field
- **THEN** it is shown as a list of open matches with every row property, and nothing is written to the view

### Requirement: Dashboards
A view of kind `dashboard` SHALL display up to six panels, chosen from saved list views and item cards, laid out in a responsive grid that stacks on narrow screens. A saved list panel SHALL show its name, open-task count and first ten tasks with an "open view" action. Panels SHALL be added, removed and reordered from the dashboard header, and Tab/Shift+Tab SHALL move between panels with `j`/`k` inside one. A panel whose view has an on-drop rule SHALL be a drop target for the cards of the other panels and SHALL show that it has a rule, with the rule's wording as its accessible description; a panel without a rule SHALL not accept drops. `Shift+→` and `Shift+←` SHALL move the selected card to the next or previous panel that has a rule, applying that rule (see "Dropping a card applies the rule"), and the card SHALL stay selected. A panel whose view was deleted SHALL show a placeholder instead of failing. The board SHALL render from local data offline; a drop SHALL work offline and converge like the field operations it writes.

#### Scenario: Morning review dashboard
- **WHEN** the user creates dashboard "Morning" with panels "Today p1", "Waiting" and "Errands"
- **THEN** three panels show the respective counts and first tasks, update live, and sync to other devices

#### Scenario: Panel view deleted
- **WHEN** "Errands" is deleted while it is a panel of "Morning"
- **THEN** the panel shows "View removed" with a remove action and the other panels work normally

#### Scenario: Panel without a rule is not a target
- **WHEN** the user drags a card over a panel whose filter has no on-drop rule
- **THEN** the panel does not light up as a target, and releasing the card there changes nothing

#### Scenario: Keyboard move between columns
- **WHEN** a card is selected in the first panel of a board whose second panel has the rule "priority 2", and the user presses `Shift+→`
- **THEN** the task's priority becomes 2, the card is shown selected in the second panel, and `Shift+←` back to a first panel without a rule does nothing

#### Scenario: Keyboard move skips panels without a rule
- **WHEN** a card is selected in the first of three panels, the second has no rule and the third has one, and the user presses `Shift+→`
- **THEN** the third panel's rule is applied and the card is selected there

## ADDED Requirements

### Requirement: Item cards in saved dashboards
The dashboard editor SHALL let the user add a personal stat, goal, measure, project or activity as a card. Each card SHALL open its item and show its name and current value or progress where available. Cards SHALL update from local data offline. Their selection and order SHALL sync as part of the dashboard, converging as a single field. Adding or removing a card SHALL NOT change Today, sidebar favourites or another dashboard.

#### Scenario: Mixed panels on two devices
- **WHEN** a user adds one of each item kind beside a saved task view offline and changes the order
- **THEN** the dashboard shows six panels in that order, the user cannot add a seventh, and a second device shows the same selection and order after sync

#### Scenario: Numbers match the item's page
- **WHEN** a user opens a dashboard with an item card
- **THEN** the card shows the stat's current level, the goal's progress, the measure's latest reading with its unit, the project's open-task count, or the activity's total for today with its unit, according to the kind
- **AND** a missing reading or score is not shown as a measured zero
- **AND** activating the card by pointer or keyboard opens that item's page

#### Scenario: Unavailable item
- **WHEN** a selected item is deleted, becomes inaccessible or belongs to a disabled feature
- **THEN** the dashboard offers to remove its panel without showing the item's name or value, and other panels remain usable

#### Scenario: A task beside an item card
- **WHEN** a user moves a task by keyboard toward an item card followed by a list panel that has a drop rule
- **THEN** the task skips the card and the list panel's rule applies
