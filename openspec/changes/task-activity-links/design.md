# Design

## Context

Activity additions use individual tallies. Personal effects already link records without changing shared tasks. Web and Go plan writes separately.

## Goals / Non-Goals

Treat a linked task completion and its log as one action. No historical replay, new routes or shared metadata.

## Decisions

- Store the private link as an effect from the task to the activity, not an ID on shared content. Check access and live targets before planning writes. Keep existing op fields; any new provenance fields must be additive.
- Use a stable source key rather than a random ID or subtraction from a day total. Preserve the serving at completion. Include generated changes in the original op and undo batch. Replay must not dispatch another user action.
- Use the existing editor's optional settings rows and picker. No new pattern, default task property, chrome, scroll region, navigation destination or shortcut.
- Reuse the habit link planner's tally and undo logic. Key by link and task or occurrence identity, not by due date or device. Include bulk completion and final occurrences. Run opted-in habit check-ins for task-generated entries in the same batch. Suppress any further activity logs from those check-ins.

## Risks / Trade-offs

Tally dates are immutable. Resolve conflicting completion dates against the winning source and retract stale entries rather than moving a tally in place. Test replay, undo and independent additions together. No dependency or container change.
