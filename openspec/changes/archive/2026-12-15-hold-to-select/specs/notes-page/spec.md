# Spec Delta

## MODIFIED Requirements

### Requirement: Ticking notes
In List mode the Notes page SHALL let the user tick standalone notes with the keys and gestures of task lists (`bulk-actions` "Select tasks with the keyboard" and "Select with a pointer, a hold or the grip"): `x` or Space on the cursor row, `Shift+↓`/`Shift+↑` for a range, `Ctrl`/`⌘`+click and Shift+click, the grip on touch screens, `Ctrl`/`⌘`+`A` once a note is ticked, Escape to clear, and **Select notes** in the header's overflow menu to show the checkboxes without ticking. Task notes, project notes and notes the user may only read SHALL never be ticked: a range SHALL pass over them and select-all SHALL leave them out. While notes are ticked the page SHALL show the selection bar with the count, an Actions button and Clear. Selection SHALL be device state, never an operation or synced, SHALL be cleared when the user leaves the page or switches to Graph mode, and SHALL drop a ticked note that leaves the list.

#### Scenario: Tick a range
- **WHEN** the cursor is on the standalone note "Agenda 3 Nov" and the user presses `x`, then `Shift+↓` three times over the rows "Agenda 4 Nov", the task note "Call the plumber" and "Agenda 5 Nov"
- **THEN** the three standalone notes are ticked, the task note is not, and the bar reads "3 selected"

#### Scenario: Select all skips read-only notes
- **WHEN** the list shows ten standalone notes, two of them in a project where the user is a viewer, one is ticked and the user presses `Ctrl+A`
- **THEN** eight notes are ticked

#### Scenario: Leave the page
- **WHEN** four notes are ticked and the user presses `g t`
- **THEN** Today opens, and back on Notes nothing is ticked
