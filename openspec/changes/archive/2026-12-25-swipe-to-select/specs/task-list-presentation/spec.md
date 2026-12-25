## MODIFIED Requirements

### Requirement: Inline title editing
In the list layout of the Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned to me, projects, labels and places, a qualifying fine-pointer click on the title of the row that was already selected when the press began SHALL turn its title into a text field in place, with the caret where the user clicked ("A click selects the row, a second click edits its title"). This SHALL hold with the task page preference, beside the side panel and in the Inbox's split alike. `F2` on a selected editable row SHALL open the same editor with the caret at the end. Enter or a click outside the row SHALL save the title and end editing without opening an add field. Esc SHALL discard the title change and leave the row selected. `Shift+Enter` SHALL save and open the task. Only one row SHALL be edited inline at a time. Pressing and moving in its field selects text, and the other rows stay draggable. Edits SHALL apply locally at once, work offline and converge per field like any title edit, also while the side panel shows the same task. Viewers SHALL never get the inline editor. Under the account's "Open details" choice ("Click a task to: the account's choice and the server's default") a click SHALL never start the editor; `F2` and **Edit** still do. The row's controls keep their own actions.

The existing single-row actions menu SHALL offer **Edit** in those lists for one writable task or subtask. On touch, the menu is reachable with the existing hold gesture and through More actions where available. The action SHALL select the row and focus the title field in the same row without opening the task. The compact touch editor SHALL provide visible and accessible **Save** and **Cancel** controls. It uses the existing title operation, leaves the checkbox and nesting controls in place and restores focus to the list after saving or cancelling. The bulk menu and viewers SHALL have no Edit action.

On a phone, Edit in the menu SHALL open the compact title editor. A short right swipe SHALL select and a full left swipe SHALL open Schedule.

#### Scenario: Fix a typo in place
- **WHEN** "Renew pasport" is the selected row and the user clicks inside its title between "pas" and "port", types `s` and presses Enter
- **THEN** the title is "Renew passport", no panel or page opened, and the row stays selected

#### Scenario: Cancel
- **WHEN** the user is editing a title inline and presses Esc
- **THEN** the title is unchanged, the editor closes and the row is still selected

#### Scenario: Keyboard start
- **WHEN** a row is selected with `j` and the user presses `F2`
- **THEN** the row's title becomes editable with the caret at the end

#### Scenario: Open the details from the editor
- **WHEN** the user is editing inline and presses `Shift+Enter`
- **THEN** the title is saved and the task opens on that task

#### Scenario: Edit beside the side panel
- **WHEN** the side panel shows "Order the tiles", its row is selected, and the user clicks its title in the list, types " and grout" and presses Enter
- **THEN** the row's title is edited in place, the panel's title reads "Order the tiles and grout", and the panel stays open on it

#### Scenario: Panel open means switch
- **WHEN** the panel shows one task and the user clicks another task's title
- **THEN** the panel shows the clicked task and no inline editor opens

#### Scenario: Phone
- **WHEN** the user taps a task's title on a 390 px wide touch screen
- **THEN** the task opens as its page as before, and no title field opens

#### Scenario: Edit a subtask from the row menu on a phone
- **WHEN** the user holds an editable subtask in a manually ordered project on a 390 px touch screen, chooses **Edit**, changes the title and taps Save
- **THEN** the field starts focused in the subtask's existing row, the task remains in the same tree position, and the title is saved without opening the task

#### Scenario: Short and full left swipes on a phone
- **WHEN** the user swipes a writable row 60 px left
- **THEN** the row settles without selecting or editing
- **WHEN** the person swipes a row 100 px left
- **THEN** Schedule opens without selecting or editing the row

#### Scenario: Cancel a title edit on touch
- **WHEN** the user changes the inline draft and taps Cancel
- **THEN** the original title remains and the row receives focus

#### Scenario: Viewer on touch
- **WHEN** a viewer holds a subtask in a shared project
- **THEN** the action menu has no **Edit** and a tap can still open the subtask

#### Scenario: Title editing is a separate choice on a hybrid
- **WHEN** a user taps a title with a finger on a 1024 px tablet with a mouse connected
- **THEN** the tap opens the task as before and the same row's **Edit** menu action remains available only for editable tasks

#### Scenario: Saving an existing title leaves creation idle
- **WHEN** a user edits a nested subtask inline, changes the title and presses Enter
- **THEN** the title saves, the row stays at the same level, focus returns to the list, and neither a new task nor an add field appears

#### Scenario: Viewer
- **WHEN** a viewer of a shared project clicks the title of the selected row
- **THEN** no title field opens and the row stays selected

#### Scenario: Preference to open details
- **WHEN** a device had stored the old device preference "Click a task to: Open details", the account's choice is "Select, then edit the title", and the user clicks the title of a row that is not selected with the task page preference
- **THEN** the row is selected and no page opens, as on the account's other devices

#### Scenario: Selecting text does not drag
- **WHEN** the user is editing a title inline in a manually ordered list and drags across the words in its field
- **THEN** the words are selected, the row does not move, and every other row can still be dragged

#### Scenario: Empty area opens the panel
- **WHEN** a user with the side panel clicks a row in the space between its title and its project name
- **THEN** the row is selected and the task shows in the panel, and no inline editor opens

#### Scenario: Empty area with "Open details"
- **WHEN** a device had stored the old device preference "Click a task to: Open details", the account's choice is "Select, then edit the title", and the user clicks a row's left padding with the task page preference
- **THEN** the row is selected and no page opens

#### Scenario: Controls keep their actions
- **WHEN** the user clicks a row's checkbox, its chevron or its revealed More action
- **THEN** the task completes, its subtasks fold, or the row menu opens, and no title field opens

#### Scenario: A drag does not open
- **WHEN** the user presses a row's empty area, drags it to another place in a manually ordered list and releases
- **THEN** the task moves and the panel does not open

### Requirement: Swipe actions on rows
On a touch screen a full left swipe of at least 96 px SHALL open Schedule. A swipe right on a selectable task or subtask SHALL show Select and, on release from 48 px up to but excluding 96 px, tick that row once, enter Select mode and show the bulk bar. At 96 px or more the action SHALL change to Complete or Reopen and release SHALL apply it without selecting. Below 48 px right pulls SHALL cancel. A subsequent tap on another eligible row SHALL toggle it. Selection SHALL work offline without writing, syncing or recording Undo. The gesture SHALL mirror in right-to-left layouts. Lock after 12 px horizontal movement with less than 8 px vertical travel. Translate up to 120 px with a tinted icon and action word. On selectable rows a fast flick SHALL respect the same distance thresholds. Return within the UI duration on cancellation. Keep completion feedback and Undo. Completion and scheduling use the same local operations as the menu and converge per field after reconnecting. Provide menu alternatives for Complete, Select and Schedule. Disable row swipes while selecting, editing, read-only, on fine pointers, in Trash, on cards and calendar blocks. Preserve hold and drag. On first use per device peek the first eligible row 40 px right and back unless reduced motion is enabled and explain both actions in a toast.

#### Scenario: Swipe right completes
- **WHEN** the user drags a Today row 100 px to the right and lifts the finger
- **THEN** the task is completed with the completion feedback, the Undo toast appears, and the counts update

#### Scenario: Short pull cancels
- **WHEN** the user drags a row 47 px to the right and lets go
- **THEN** the row returns to its place and nothing changes

#### Scenario: Flick commits
- **WHEN** the user flicks a row to the right, releasing at 70 px after a fast move
- **THEN** the task is selected and remains open

#### Scenario: Swipe left schedules
- **WHEN** a person swipes 100 px left and chooses Tomorrow
- **THEN** the date changes to tomorrow, Undo appears and the row remains unselected

#### Scenario: Swipe right selects offline
- **WHEN** a person swipes a subtask 60 px right offline and taps a second task
- **THEN** both are ticked, the bar shows two and neither task is opened or changed

#### Scenario: Cancel a right swipe
- **WHEN** a person returns to 30 px before release or receives pointer cancellation
- **THEN** the row settles without entering selection

#### Scenario: Select from the subtask checklist
- **WHEN** a person swipes right on an open subtask in task details
- **THEN** a short swipe starts selection within the checklist, another tap toggles another subtask and a long left swipe outside selection opens Schedule

#### Scenario: Vertical scroll is never a swipe
- **WHEN** the user drags a finger 30 px down and 10 px sideways over a row
- **THEN** the list scrolls and the row does not move

#### Scenario: No swipe during a selection
- **WHEN** two rows are ticked and the user drags a third row to the right
- **THEN** the row does not move and the list scrolls or nothing happens, and the row's checkbox ticks it on tap

#### Scenario: The menu has the same actions
- **WHEN** a touch user opens a row's menu
- **THEN** Complete, Select and Schedule are available without swiping

#### Scenario: Viewer cannot swipe
- **WHEN** a member with the viewer role drags a row of a shared project to the right
- **THEN** the row does not move and the task stays open

#### Scenario: Offline swipe
- **WHEN** the device is offline and the user swipes a row 100 px right
- **THEN** the task is completed at once, the op is queued, and other devices converge on the completed state after sync

#### Scenario: The cue runs once
- **WHEN** a touch device shows its first list with tasks
- **THEN** the first row peeks right and back once and a toast explains Select, Schedule and Complete, and no later list on that device shows the cue

#### Scenario: Reduced motion cue
- **WHEN** reduced motion is requested on a device that has not seen the cue
- **THEN** the toast is shown and no row moves

### Requirement: Touch title editing
On touch screens the Edit menu action on a writable task or subtask SHALL open the compact title editor with Save, Cancel and a Done return key. Tapping the title outside selection SHALL open the task.

Each way of ending the edit SHALL do one thing:
- Return, Save, or a tap or click that starts outside the editor and outside the pickers it opened SHALL save the title.
- A finger or pen tap on another task row of the list SHALL do nothing else: it SHALL not open, tick or expand that row.
- A tap elsewhere (the tab bar, the add button, a toast, the header, the side panel) and a mouse or trackpad click SHALL save and then act as usual.
- A press outside that moves (a scroll or a swipe), a long press, a second finger, and a press released in a menu or sheet SHALL leave the editor open.
- **Cancel** SHALL discard the change.

While the on-screen keyboard is open, the editor with its **Save** and **Cancel** SHALL stay in view above it. The edit is the task's title operation, so it SHALL apply locally at once, work offline and converge per field like any title edit. Viewers SHALL get no swipe and no editor.

#### Scenario: On an iPad
- **WHEN** the user chooses Edit for "Order the tiles" on a 1024 px touch screen
- **THEN** the title becomes the compact editor in the row with the keyboard's return key reading Done, and the task does not open

#### Scenario: A tap outside saves
- **WHEN** the user is editing a title on a phone, changes it and taps another task's title
- **THEN** the new title is saved, the editor closes and the other task does not open

#### Scenario: A tap on the tab bar
- **WHEN** the user is editing a title on a phone, changes it and taps Today in the tab bar
- **THEN** the new title is saved and Today opens

#### Scenario: A trackpad click
- **WHEN** the user is editing a title on an iPad with a trackpad and clicks another task
- **THEN** the new title is saved and the click acts on the other task as it would without the editor

#### Scenario: A scroll keeps the edit
- **WHEN** the user is editing a title on a phone and scrolls the list
- **THEN** the editor stays open with the draft

#### Scenario: Return saves
- **WHEN** the user changes the title in the compact editor and presses Done on the keyboard
- **THEN** the title is saved and the editor closes

#### Scenario: Cancel
- **WHEN** the user changes the title in the compact editor and taps Cancel
- **THEN** the title is unchanged and the editor closes

#### Scenario: A subtask
- **WHEN** the user chooses Edit on a subtask on a phone, changes its title and taps outside
- **THEN** the subtask's title is saved and its parent is unchanged

#### Scenario: Above the keyboard
- **WHEN** the keyboard opens for the compact editor near the bottom of the list
- **THEN** the list scrolls so the field and its Save and Cancel sit above the keyboard

### Requirement: A click selects the row, a second click edits its title
With a fine pointer at a viewport width of at least 768 px, a mouse, trackpad or pen press on the row followed by its click SHALL be the pointer path for selection and editing. Clicking the title or empty area of a previously unselected row SHALL select it with focus on the list. Where a task shows beside the list (the side panel of `web-app` "Task details in a side panel", the Inbox's split of `inbox-triage` "Inbox list and detail") the selected task SHALL show there. An explicit click can reopen a closed side panel as specified in `web-app`. A separate title click whose press began on the selected row SHALL edit it in place ("Inline title editing") where the list has the inline editor and the task is writable. Clicking the empty area of an already selected row otherwise leaves it selected, and shows it beside the list as a first click does. A row counts as selected by click, `j`/`k`, the arrow keys, returning from the task page, or opening from the panel.

This SHALL apply to the list layout of the Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned to me, projects, labels and places. Board cards, the Filter view, saved views, Next and Waiting SHALL select on a first click in the same way; a second click there SHALL change nothing. The calendar's Day, Week, Month and Plan, the timeline, dashboards, the review screens and Close the day keep their own clicks.

A double-click on a task row of those lists or a board card SHALL open the task's page, including when the side panel or the Inbox's split is shown, unless the account has switched off "Double-click opens the page" in Settings → Appearance → Task details: that switch, on by default and shown while Open tasks is In a side panel, is the synced `user_prefs.panel_page` ("never" when off), written as one op that works offline and converges by last-writer-wins; while it is off and the side panel is shown, a double-click SHALL show the task in the side panel and Enter on the task the panel already shows SHALL keep it there (GitHub issue #3311). The second click of a double-click SHALL do nothing of its own, so a double-click on a row that was not selected never shows a title field; a double-click on the selected row whose first click turned the title into a field SHALL open the page and close the field with nothing changed. A double-click on a row's controls (the checkbox, the chevron, the selection box, the revealed actions, the disclosure, the edit bar) SHALL keep their own meaning, and a double-click inside a title already being edited SHALL select a word and open nothing.

Shift or Ctrl/⌘ clicks and Select mode SHALL keep ticking rows, drags and non-Select swipes SHALL not select or edit on release, and a row's controls keep their actions. Enter or Space on the row's open control, assistive-technology activation of it, and a click without a matching pointer press SHALL open the task as Enter does. A finger tap, including on a hybrid device with a fine pointer connected, and a click below 768 px SHALL open the task as before. The destination is the page, the side panel or the Inbox's split where they show. The keyboard SHALL be unchanged: Enter opens the task, `F2` edits the title, → shows the details and `a` adds a subtask. This rule SHALL be what a click does under the account's "Select, then edit the title", the server's default until the owner changes it; under "Open details" a click SHALL open the task as Enter does ("Click a task to: the account's choice and the server's default"). Selection works offline and performs no data write.

#### Scenario: First click selects in Today
- **WHEN** Today is shown with the task page preference on a 1280 px screen with a mouse, and the user clicks the title of "Pay rent", which is not selected
- **THEN** "Pay rent" is the selected row with focus on its open control, no title field opens and no page opens

#### Scenario: Second click edits
- **WHEN** "Pay rent" is selected and, a moment later, the user clicks inside its title
- **THEN** the title becomes a text field with the caret where the user clicked

#### Scenario: Same rule beside the side panel
- **WHEN** a user with the side panel open clicks the title of "Call the bank" in a project, then clicks it again a moment later
- **THEN** the first click selects the row and shows "Call the bank" in the panel, and the second turns its title in the list into a text field

#### Scenario: Same rule in the Inbox split
- **WHEN** the Inbox shows its split on a 1440 px screen with the task page preference and the user clicks the title of "Book the dentist" twice, a moment apart
- **THEN** the first click shows it in the pane beside the list, and the second edits its title in place

#### Scenario: Selected with the keyboard
- **WHEN** the user selects "Pay rent" with `j` and then clicks its title
- **THEN** the title becomes a text field at once

#### Scenario: Double-click opens the page
- **WHEN** the user double-clicks the title of "Pay rent", which is not selected, in a project
- **THEN** the task's page opens at `/task/<id>`, and no title field was shown

#### Scenario: Double-click on the selected row
- **WHEN** "Pay rent" is selected and the user double-clicks its title
- **THEN** the task's page opens, and the title is unchanged

#### Scenario: Selecting a word while editing
- **WHEN** a title is already being edited in place and the user double-clicks a word in its field
- **THEN** the word is selected and no page opens

#### Scenario: Empty area
- **WHEN** the user clicks a row in the space between its title and its project name, then clicks the same place again
- **THEN** the first click selects the row, the second keeps it selected and shows it beside the list where a side panel or the Inbox's split shows tasks (`row-edit-action`), and no title field or page opens

#### Scenario: A drag from the selected row
- **WHEN** "Pay rent" is selected in a manually ordered project and the user presses its title, drags it two rows down and releases
- **THEN** the task moves, and no title field opens

#### Scenario: Ticking is unchanged
- **WHEN** "Pay rent" is selected and the user Ctrl+clicks its title
- **THEN** the row is ticked, and no title field opens

#### Scenario: Board card
- **WHEN** the user clicks a card on a project's board with the task page preference, then clicks it again
- **THEN** the card is selected and no page opens; Enter or a double-click opens its page

#### Scenario: Filter view
- **WHEN** the user clicks a result in the Filter view with the task page preference
- **THEN** the result is selected and no page opens

#### Scenario: Screen reader activation
- **WHEN** a screen reader user moves to the row of "Pay rent" and activates its open control
- **THEN** the task opens as with Enter, and no title field opens

#### Scenario: Tap on a phone
- **WHEN** the user taps the title of "Pay rent" on a 390 px wide touch screen
- **THEN** the task's page opens as before

#### Scenario: Enter still opens
- **WHEN** a row is selected with a click and the user presses Enter
- **THEN** the task opens: its page, or the side panel or the Inbox's split where they show

#### Scenario: Open details as the account's choice
- **WHEN** the account's "Click a task to" is "Open details" and the user clicks the title of "Pay rent", which is not selected, with the task page preference
- **THEN** the task's page opens as with Enter, and no title field opens

#### Scenario: An old device preference is ignored
- **WHEN** a device had stored the old device preference "Click a task to" as "Expand the row" and the account follows the server's default, "Select, then edit the title"
- **THEN** a click selects the row and a second click edits its title, and no details expand under it

#### Scenario: Double-click kept in the side panel
- **WHEN** Open tasks is In a side panel, "Double-click opens the page" is off, and the user double-clicks "Call the plumber" and then presses Enter
- **THEN** the side panel shows "Call the plumber" and no task page opens
