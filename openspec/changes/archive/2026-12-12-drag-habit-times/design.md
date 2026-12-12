## Context

The grid looks up a task by the projection id, so individual times lose drag feedback. The first block of a plain habit instead edits its series.

## Goals / Non-Goals

Keep the existing gestures, calendar snapping and Undo. Keep check-in and skip semantics intact.

## Decisions

Resolve projected blocks for the existing preview and use the scheduled time as the stable key. Use the existing habit instance move field. For a single check-in, update the current firing while preserving the offset used on rollover. For separate instances, reuse their replacement reminders. Publish the schedule after a move. No schema, dependency, chrome, property, navigation, scroll or shortcut changes.

## Risks / Trade-offs

Test repeated moves and old notification cancellation. Keep ordinary scrolling available before a touch lifts.
