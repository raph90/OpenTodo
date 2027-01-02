## ADDED Requirements

### Requirement: Sublabels
A label SHALL have an optional parent label of the same workspace (`parent_id`, null for a top-level label), to any depth. Setting the parent SHALL be one operation on the label, applied locally first so it works offline, and SHALL converge under per-field last-writer-wins. A device SHALL refuse a parent that is the label itself or one of its sublabels. When concurrent moves on two devices still make a cycle, every device SHALL show the same tree without writing a repair: the label of the cycle whose parent was set last shows at the top level. A label whose parent is deleted or unknown SHALL show at the top level. A task SHALL carry only the labels applied to it: applying a sublabel SHALL NOT add its parent to the task. Names SHALL stay unique per workspace ignoring case, whatever their place in the tree, and chips and quick add `@name` SHALL show and take a label's own name.

#### Scenario: Nest a label offline
- **WHEN** the device is offline and the user makes "Meetings" a sublabel of "Work"
- **THEN** "Meetings" shows under "Work" at once, exactly one label operation is queued, and other devices show the same tree after sync

#### Scenario: A cycle is refused
- **WHEN** "Meetings" is a sublabel of "Work" and the user tries to make "Work" a sublabel of "Meetings"
- **THEN** the move is refused and the tree is unchanged

#### Scenario: Concurrent moves make a cycle
- **WHEN** device A makes "Work" a sublabel of "Meetings" offline while device B makes "Meetings" a sublabel of "Work" offline, and both sync
- **THEN** both devices show the same tree, with the label moved last at the top level, and no operation is written to repair it

#### Scenario: The parent is not stored on the task
- **WHEN** the user adds "Meetings", a sublabel of "Work", to a task
- **THEN** the task carries "Meetings" only, and its chip reads "Meetings"

### Requirement: Sublabels in the sidebar
The sidebar's Labels group SHALL show each sublabel indented under its parent, siblings in their manual order, and a label with sublabels SHALL fold and unfold like a project with sub-projects, the state kept per device. Dragging a label onto the middle of another label's row SHALL make it a sublabel of that label. Dragging it above or below a row SHALL put it at that row's level, beside it, and a drop beside a top-level row SHALL make it top level. A drop SHALL refuse a target inside the dragged label's own subtree. Alt+Up and Alt+Down SHALL move a label among its siblings, and every label menu SHALL offer **Move to…**, a picker of the other labels with **Top level**, as the keyboard way to nest, leaving out the label's own subtree. Dropping a task on any label row SHALL still add that label to the task. The labels overview SHALL show the same tree.

#### Scenario: Drag to nest
- **WHEN** the user drags "Reviews" onto the middle of the "Work" row
- **THEN** "Reviews" shows indented under "Work", "Work" offers its fold arrow, and one or two label operations are queued

#### Scenario: Drag out to the top level
- **WHEN** "Reviews" is a sublabel of "Work" and the user drags it below the top-level row "Home"
- **THEN** "Reviews" becomes a top-level label placed after "Home"

#### Scenario: Nest from the menu
- **WHEN** the user opens the menu of "Reviews", chooses **Move to…** and picks "Work"
- **THEN** "Reviews" becomes a sublabel of "Work", and the picker never offered "Reviews" or its sublabels

#### Scenario: Fold a parent
- **WHEN** the user folds "Work" in the sidebar and reloads
- **THEN** its sublabels stay hidden on this device, and other devices keep their own state

#### Scenario: Task dropped on a sublabel
- **WHEN** the user drops a task on the "Meetings" row
- **THEN** the task gains "Meetings" and keeps its other labels, as for any label

### Requirement: Sublabel sections on the label page
A label page SHALL list the label's own open tasks first, with the page's display options (grouping, order, completed tasks) applied as before. After them it SHALL show one section per direct sublabel, in sidebar order, headed by the sublabel's name, each listing that sublabel's open tasks, with its own sublabels as sections nested inside it. A task SHALL show once on the page, in the section of its deepest label there; when two of its labels are equally deep, the first in sidebar order wins. A task that carries the page's label and none of its sublabels SHALL show among the label's own tasks. A task that carries only a sublabel SHALL show only under that sublabel's section. A section's count SHALL include the tasks of the sections nested in it, and the page's count SHALL include every section's tasks whether folded or not. A section's rows SHALL leave out the chip of the label its heading names. A section SHALL fold per device and open the sublabel's own page from its heading (on a wide screen; on a phone the sections are not indented and the drawer opens each sublabel). The sections SHALL be derived from local data, so they are live and correct offline.

#### Scenario: Sections in order
- **WHEN** "Work" has the sublabels "Meetings" and "Reviews", and "Meetings" has "1:1s"
- **THEN** the "Work" page lists the tasks carrying "Work", then a "Meetings" section with "1:1s" nested inside it, then a "Reviews" section

#### Scenario: A task with only a sublabel
- **WHEN** a task carries "Meetings" but not "Work"
- **THEN** on the "Work" page it shows under the "Meetings" section only

#### Scenario: A task with the label and a sublabel
- **WHEN** a task carries both "Work" and "Meetings"
- **THEN** on the "Work" page it shows once, under the "Meetings" section, not among the label's own tasks

#### Scenario: Two sublabels as deep
- **WHEN** a task carries "Reviews" and "Meetings", both directly under "Work", and "Reviews" comes first in the sidebar
- **THEN** on the "Work" page it shows once, under the "Reviews" section

#### Scenario: Display options apply to the label's own tasks
- **WHEN** the "Work" page is grouped by priority
- **THEN** its own tasks are grouped by priority and the sublabel sections follow, each in the page's order

### Requirement: Deleting a label with sublabels
Deleting a label SHALL move each of its direct sublabels up one level, to the deleted label's parent (the top level for a top-level label), in the same batch as the deletion, so Undo brings the tree back in one step. It SHALL never delete a sublabel or remove a sublabel from a task. The confirmation SHALL say how many sublabels move up. Merging a label into another SHALL move its sublabels under the target, except that a sublabel whose subtree holds the target moves to the source's parent instead.

#### Scenario: Delete a parent
- **WHEN** the user deletes "Work", which has the sublabels "Meetings" and "Reviews"
- **THEN** both become top-level labels, keep their tasks, and Undo puts them back under a restored "Work"

#### Scenario: Delete a middle label
- **WHEN** "Meetings" is under "Work", "1:1s" is under "Meetings", and the user deletes "Meetings"
- **THEN** "1:1s" shows directly under "Work"

### Requirement: Sublabels in the API and the assistant tools
`POST` and `PATCH /api/v1/labels` SHALL accept `parent_id`, a label id or null, and return it. The API SHALL refuse with 400 `invalid_input` a parent that is unknown, deleted, in another workspace, the label itself or one of its sublabels. Deleting a label through the API SHALL move its sublabels up one level, as the app does. The MCP tools `create_label` and `update_labels` SHALL accept `parent`, a label id or name (null to move to the top level), with the same refusals. The routes keep their authentication.

#### Scenario: Nest through the API
- **WHEN** a script PATCHes `{"parent_id": "<Work id>"}` to `/api/v1/labels/<Meetings id>` with a bearer token
- **THEN** the response is 200 with `parent_id` set, and devices show "Meetings" under "Work" after their next sync

#### Scenario: A cycle through the API
- **WHEN** a script PATCHes "Work" with the id of its sublabel "Meetings" as `parent_id`
- **THEN** the response is 400 `invalid_input` and the label is unchanged

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials PATCHes a label's `parent_id`
- **THEN** the response is 401 `unauthorized`

#### Scenario: Create a sublabel from the assistant
- **WHEN** an assistant calls `create_label` with `{"name": "Hiring", "parent": "Work"}`
- **THEN** "Hiring" is created under "Work"

### Requirement: Label board
A label page whose label has sublabels SHALL offer a List/Board switch, kept per device; a label without sublabels SHALL not offer it. The board SHALL show a "No sublabel" column first, then one column per direct sublabel in sidebar order. A task SHALL show in the column of the direct sublabel it carries, or whose subtree holds one of its labels; a task in two sibling columns SHALL show in the first, in sidebar order; a task that carries only the label itself SHALL show under "No sublabel". Order within a column SHALL be the label's manual order. Dropping a card on another column SHALL replace the task's label of the column it left with that column's sublabel, keeping its other labels, in one undoable operation on the task. Dropping it on "No sublabel" SHALL remove that sublabel and add the label itself when the task lacks it. The labels that leave are those of the column's subtree, so a card placed by a deeper sublabel drops that sublabel. A drop among a column's cards SHALL also place the card there in the label's manual order, in the same operation; a drop within its own column SHALL only reorder. Shift+Left and Shift+Right SHALL move the selected card to the next column, as on a project board. On a phone the board SHALL behave as a project's board does. The board works offline and converges like any label change.

#### Scenario: Columns
- **WHEN** "Work" has the sublabels "Meetings" and "Reviews" and the user switches its page to Board
- **THEN** the columns read "No sublabel", "Meetings", "Reviews", and a task carrying "1:1s" (under "Meetings") shows in "Meetings"

#### Scenario: Move a card
- **WHEN** the user drags a task carrying "Meetings" and "urgent" to the "Reviews" column
- **THEN** the task carries "Reviews" and "urgent", and Undo restores "Meetings"

#### Scenario: Drop on No sublabel
- **WHEN** the user drags a task carrying only "Reviews" to "No sublabel"
- **THEN** the task carries "Work" and no longer carries "Reviews"

#### Scenario: No switch without sublabels
- **WHEN** the user opens the page of a label without sublabels
- **THEN** no List/Board switch is offered

#### Scenario: A card placed by a deeper sublabel
- **WHEN** a task carries "1:1s" (under "Meetings") and the user drags it to "Reviews"
- **THEN** the task carries "Reviews" and no longer carries "1:1s"

#### Scenario: A task in two sibling sublabels
- **WHEN** a task carries "Meetings" and "Reviews" and the user drags it to "Hiring"
- **THEN** it showed in "Meetings" only, and after the drop it carries "Reviews" and "Hiring"

#### Scenario: Reorder within a column
- **WHEN** the user drags a card above another card of the same column
- **THEN** the label's manual order changes and the task's labels do not
