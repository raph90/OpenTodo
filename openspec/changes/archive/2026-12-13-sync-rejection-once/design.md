## Context
BroadcastChannel clones each snapshot. An unchanged refusal becomes a new object for each listener.
## Goals / Non-Goals
Keep genuine warnings and stop historical replays. No data migration.
## Decisions
Only include a rejection on the update that announces it. Keep unread notifications locally until rendered. No new fields, dependencies, chrome, scroll areas or shortcuts.
## Risks / Trade-offs
A later sync can finish before React renders. Preserve pending notices across status updates and acknowledge only the notice rendered.
