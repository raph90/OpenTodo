## MODIFIED Requirements

### Requirement: Resurface screen
Resurface SHALL show one note at a time at reading width: its age, project and labels above the rendered note, and a counter "{n} of {total}" in the header. Activating the note SHALL open it for editing. The decisions SHALL be buttons with keys: → Keep, t Make task, e Shelve, Enter opens the note. On a phone the buttons SHALL sit in a bar at the bottom, at least 48 px tall, and a swipe right SHALL keep and a swipe left shelve. With nothing left it SHALL say "Done for today" with Back to notes. Resurface SHALL open from Resurface in the Notes page's menu, from the palette, with g b, and from the weekly review's Notes step.

#### Scenario: Open from the sidebar
- **WHEN** three notes are waiting and the person chooses Resurface in the Notes page's menu
- **THEN** the first note shows with "1 of 3"

#### Scenario: Swipe on a phone
- **WHEN** the person swipes a note to the right past the commit distance
- **THEN** the note is kept and the next one shows
