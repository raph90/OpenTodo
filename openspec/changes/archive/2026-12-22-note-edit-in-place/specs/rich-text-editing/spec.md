## MODIFIED Requirements

### Requirement: Editing toolbar on touch screens
On a coarse pointer, while the editor has focus, one row of formatting controls (bold, italic, link, bullet list, checklist, and a More menu with the remaining commands) SHALL be shown above the editor inside the panel's own scroller; it SHALL not be shown at rest on a coarse pointer, it SHALL be shown on a fine pointer only through the Formatting toggle (`Formatting toggle on computers`, and the comment composer's toggle), it SHALL never be a new chrome row of any page, and every control SHALL have an accessible name. A project's or goal's note is the exception: its row sits under its text at rest and while editing, never sticky (project-notes "Editing the note in place"). The row SHALL be a toolbar named "Formatting" that is one Tab stop, moves between its controls with the arrow keys, Home and End, and returns focus to the editor on Escape.

#### Scenario: Phone editing
- **WHEN** the user taps into the notes on a phone
- **THEN** the toolbar row appears above the notes, tapping Bold applies bold to the selection, and leaving the notes hides the row

#### Scenario: Arrow keys in the row
- **WHEN** focus is on the row's Bold control and the user presses Right, then End
- **THEN** focus moves to Italic, then to the More menu, and Tab leaves the row in one step

### Requirement: Formatting toggle on computers
On a fine pointer, every note the user may edit (task notes on the task page and in the docked panel, project notes, and every later note that uses the same editor) SHALL show a Formatting toggle at the note's top end corner, visible while the pointer is over the note or focus is within it and always while pressed, in the Tab order just before the note's text. Activating it SHALL show the formatting row above the note, at rest as well as while the note has focus, inside the panel's or page's own scroller; activating it again SHALL hide the row. Whether the row is shown SHALL be remembered on the device for notes, separately from the comment composer, and SHALL be the same in every note on that device. The toggle SHALL be a button named "Formatting" whose pressed state is announced; buttons in the row SHALL keep the note's selection and return focus to the note. Read-only notes SHALL show no toggle. A project's or goal's note is the exception: its row sits under its text at rest and while editing, never sticky (project-notes "Editing the note in place"). Nothing about the toggle is stored in the note or synced, so offline behaviour and convergence of notes are unchanged.

#### Scenario: Bold with the mouse
- **WHEN** the user on a computer hovers a task's note, activates the Formatting toggle, selects a word in the note and activates Bold in the row
- **THEN** the word is bold, the toggle is announced as pressed, and the row stays shown above the note

#### Scenario: Remembered on the device
- **WHEN** the user turns the row on in one task's note and later opens a project's note on the same computer
- **THEN** the project note shows the row with the toggle pressed, and another computer of the same account does not

#### Scenario: Keyboard only
- **WHEN** the user presses Shift+Tab from inside a note, presses Enter on the Formatting toggle, then Tab into the row and Right twice
- **THEN** the row is shown, focus moves to the toggle, then to the row's first control and then to Link, and Escape returns focus to the note with its selection

#### Scenario: Viewer
- **WHEN** a viewer of a shared project opens a task's note on a computer
- **THEN** no Formatting toggle is shown

#### Scenario: Phone unchanged
- **WHEN** the user taps into a note on a phone
- **THEN** no toggle is shown and the row appears while the note has focus, as before

### Requirement: The formatting row stays in view
While the formatting row is shown (on a coarse pointer while the editor has focus, or through the Formatting toggle), it SHALL stay in view while a long note scrolls: at the top of the panel's or page's own scroller, just under the page's sticky header, on the scroller's background, with the note's corner buttons beside it, until the note's end scrolls past. It SHALL not become a chrome row of the page nor add a scroll region. A project's or goal's note is the exception: its row sits under its text at rest and while editing, never sticky (project-notes "Editing the note in place"). A line of the note that wraps SHALL start at the text's edge, in a list item too. Nothing is stored, so offline behaviour and convergence are unchanged.

#### Scenario: Formatting halfway down a long note
- **WHEN** the user on a phone writes in a note longer than the screen and scrolls to its middle
- **THEN** the formatting row is under the page's header, and tapping Bold applies bold to the selection

#### Scenario: Past the note's end
- **WHEN** the user scrolls on to the note's Project and Labels
- **THEN** the row has left with the note's end and no longer covers anything

#### Scenario: A wrapped bullet
- **WHEN** a bullet's text wraps onto a second line
- **THEN** the second line starts exactly under the first line's first letter
