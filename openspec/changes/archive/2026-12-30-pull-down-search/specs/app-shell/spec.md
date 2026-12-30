## MODIFIED Requirements

### Requirement: Pull down to sync on a touch device
On a touch device, a finger that pulls the page down from the top of the page's scroller SHALL, once per pull, when it is released past the pull distance, open Search and ask for a sync now; a shorter pull SHALL do nothing. A mark SHALL follow the pull and SHALL go on release; the sync SHALL run without a mark.

The pulled Search SHALL show its text field at the top of the screen, focused with the on-screen keyboard up, its results below it, and Cancel at the field's end, with no title row and no mode tabs (the mode prefixes still switch mode). Its matches SHALL be ordered projects first, then the other kinds of item, then commands, each in match order; with nothing typed it SHALL show the Search list as usual. The app SHALL never reload for a pull, and the open page, its scroll position and unsaved input SHALL stay as they were.

The pull SHALL start only with one finger, on a page scrolled to its top, with a move that is clearly vertical. It SHALL NOT start from a mouse, a trackpad or a wheel, in the strip at the left edge that belongs to the edge swipe, inside a scroller within the page that has something to scroll (the calendar grid, a board column), on a focused text field, while text is selected, on a handle that takes its own drag, while a drag is lifted, or while a dialog or sheet is open. A move that turns sideways SHALL be left to the row swipes. While another pulled sync runs, a pull SHALL open Search without asking for another sync.

With reduced motion, the mark SHALL appear in place instead of following the finger and SHALL NOT turn.

The pull changes nothing stored. Offline, signed out or with the device locked, it SHALL say so in a toast with the sync status's own words ("Offline", "Signed out", "Locked"), a sync error SHALL be shown with its sentence, and pending changes SHALL stay queued as before. What the sync brings converges as any sync does; the pull adds no write path.

#### Scenario: Pull on Today
- **WHEN** a person on a phone pulls Today down from its top past the pull distance and lets go
- **THEN** Search opens with its field at the top, focused, and the keyboard up; one sync runs without a mark; and Today is still open at its top behind Search

#### Scenario: Projects first
- **GIVEN** a project "Home renovation" and tasks whose titles contain "home"
- **WHEN** the person pulls down and types "home"
- **THEN** "Home renovation" is the first result, above the tasks, and commands come last

#### Scenario: Cancel
- **WHEN** the person taps Cancel in the pulled Search
- **THEN** Search closes and the page is as it was

#### Scenario: A short pull
- **WHEN** a person pulls the list down a little and lets go
- **THEN** the mark returns, Search does not open and no sync is asked for

#### Scenario: Offline
- **WHEN** a person on a phone without a connection pulls the Inbox down and lets go
- **THEN** a toast says "Offline", nothing reloads, and their unsynced changes stay pending

#### Scenario: A scrolled list
- **WHEN** a person has scrolled a list down and drags a finger down
- **THEN** the list scrolls back and no sync is asked for

#### Scenario: A row swipe
- **WHEN** a person swipes a task row sideways on a list at its top
- **THEN** the row's own swipe runs and no mark appears

#### Scenario: Inside the calendar
- **WHEN** a person drags a finger down inside the Week grid
- **THEN** the grid scrolls or keeps its own gesture and no sync is asked for

#### Scenario: A mouse
- **WHEN** a person on a computer drags the list down with a mouse or scrolls up at the top with a trackpad
- **THEN** nothing happens, and the gesture's code is not loaded

#### Scenario: Reduced motion
- **WHEN** a person who asked for reduced motion pulls a list down
- **THEN** the mark appears in one place without following the finger, and Search opens on release as usual
