## Context
Daily totals cannot fix one specific entry or its note.

## Goals / Non-Goals
Editing activity entries. Preserve existing synced history.

## Decisions
Open the existing Log dialog from a history entry. Patch changed fields only. Day keys are immutable so date changes replace the original in a single undoable batch. Keep older aggregates editable without inventing timestamps.

## Risks / Trade-offs
Test previous data alongside new behavior and verify on narrow screens.
