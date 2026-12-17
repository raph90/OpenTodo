## Why
Daily totals cannot fix one specific entry or its note.

## What Changes
The owner SHALL be able to edit an entry’s amount, date and note or remove the entry with Undo. Changes SHALL update daily totals and the effects derived from them.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `activities`: Editing activity entries

## Impact
Open the existing Log dialog from a history entry. Patch changed fields only. Day keys are immutable so date changes replace the original in a single undoable batch. Keep older aggregates editable without inventing timestamps.
