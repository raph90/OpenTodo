# Design

## Context

The split planners copy task fields and reminders. A private activity link is a separate `effect`. Completion looks up the occurrence’s series, not its ancestors. The assistant has a planner for linked writes but no standalone split tool.

## Goals / Non-Goals

Keep the new link independent. Do not change how completion finds links or how shared tasks sync.

## Decisions

1. Copy the editor’s live task effect at split time. Following ancestors on every completion would revive links after an explicit unlink. Use the existing `task-activity` ID based on the editor and piece, not the source effect ID.
2. Include the effect in the web batch before computing Undo. Share Go planning between the REST split batch and the assistant’s activity planner for changes that create a piece. Do not issue a separate write that could fail after the split.
3. Keep the existing effect schema and permissions. A task field would expose private data to collaborators. No dependencies or migration.

## Risks / Trade-offs

- Split retries could overwrite a new link → avoid replacing an existing live link.
- Ordinary edits could restore a removed link → act only on creation of a split piece, not later edits.
