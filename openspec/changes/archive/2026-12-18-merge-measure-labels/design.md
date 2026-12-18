# Design

## Context

`planMergeLabels` and `planDeleteLabel` share `relabel`. Measures keep deleted label IDs so restoring a deleted label restores its category.

## Goals / Non-Goals

Use the existing undo history across tasks and measures. Do not change plain deletion or the data model.

## Decisions

Plan measure label patches only for a merge. Reuse the task replacement rule and send all changes through `mergeLabelsUndoable`. A separate measure write would split Undo. No new fields or dependencies are needed.

## Risks / Trade-offs

- Changing the shared deletion path could erase category membership. Test that plain deletion leaves measure label IDs intact.
