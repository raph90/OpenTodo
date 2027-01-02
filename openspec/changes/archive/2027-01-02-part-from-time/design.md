## Context

`placedPart` and the due order read the stored part first. Calendar drops write only the time, so a habit record inherits its series' part and keeps it at any time.

## Decisions

- D1. The time wins. Placement, the due order and Today's timeline read the due time's part first, then the stored part, then (for untimed slotted tasks) the slot's start. Reading, not writing: no record needs repair.
- D2. A part write drops the time. With the time winning, a part set on a timed task would change nothing a person sees, so every interactive part writer goes through `partPatch`, which is the Do on row's `doOnPatch`: the date stays, the time and its zone go, in the same batch with Undo. A series goes through the date check as a date drop does.
- D3. Other writers unchanged. REST, MCP, the CLI and rules still write the part alone; the time keeps placing such a task.

## Risks

- An older client still places a timed task with a part by the part. Only tasks holding both differ, and new writes no longer create them from the web app.
