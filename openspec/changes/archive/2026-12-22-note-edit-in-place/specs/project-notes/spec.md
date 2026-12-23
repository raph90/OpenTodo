## MODIFIED Requirements

### Requirement: Editing the note in place
A user who may edit the note SHALL open it for editing in place by activating the note or pressing <kbd>Shift</kbd>+<kbd>P</kbd> in the project view, in the same rich-text editor as task notes, with the same formatting, keyboard shortcuts, size limit and remote-edit behaviour. <kbd>Esc</kbd> SHALL leave the editor with the note saved. The note SHALL be edited where it is read, a goal's note as a project's: no frame, border or added padding, so its text does not move when editing starts, and its headings keep their read sizes. The formatting row and the note's corner buttons SHALL sit on one row under the text, at its end, not sticky. A click or focus outside the note SHALL also leave the editor with the note saved; a press inside the note or in an overlay the editor opened (a menu, the link dialog) SHALL not, nor SHALL a secondary-button press or a press released without a click. Task notes keep their own layout. A viewer SHALL see the note as read-only text.

#### Scenario: Keyboard edit
- **WHEN** an editor presses <kbd>Shift</kbd>+<kbd>P</kbd> in a project while no text field has focus
- **THEN** the note editor opens with the caret at the end of the note, and <kbd>Esc</kbd> closes it with the text kept

#### Scenario: Remote edit while editing
- **WHEN** another member changes the note while the user is typing in it
- **THEN** the change appears in place without discarding the user's typing or moving the caret

#### Scenario: Size limit
- **WHEN** a project note reaches the document size limit of `rich-text-editing`
- **THEN** the editor refuses further input and shows the same warning as a task note, and no operation the server would reject is written

#### Scenario: Click away
- **WHEN** an editor is typing in a project's note and clicks the project's task list
- **THEN** the editor closes with the text kept, and the text did not move when the editor opened

#### Scenario: Menu inside the editor
- **WHEN** an editor opens the slash menu in the note and picks a row
- **THEN** the command applies and the note stays in editing

#### Scenario: Tab away
- **WHEN** an editor right-clicks the note, dismisses the context menu and presses Tab to a control outside the note
- **THEN** the editor closes with the text kept
