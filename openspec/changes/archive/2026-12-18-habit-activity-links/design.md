# Design

## Context

Activity additions use individual tallies. Personal effects already link records without changing shared tasks. Web and Go plan writes separately.

## Goals / Non-Goals

Treat a linked habit completion and its log as one action. No historical replay, new routes or shared metadata.

## Decisions

- Store the private link as an effect from the habit to the activity, not an ID on shared content. Check access and live targets before planning writes. Keep existing op fields; any new provenance fields must be additive.
- Use a stable source key rather than a random ID or subtraction from a day total. Preserve the serving at completion. Include generated changes in the original op and undo batch. Replay must not dispatch another user action.
- Use the existing editor's optional settings rows and picker. No new pattern, default task property, chrome, scroll region, navigation destination or shortcut.
- Key the generated log by link and habit day. Check the full amount or all required instances, including after sync reconciliation. A missed threshold removes only that key. Never turn an ordinary correction into a fresh direct log.
- Store reverse opt-in on the link. For a direct or task-generated addition, never a habit-generated one, plan missing progress on its date through existing habit rules. Keep prior progress and suppress forward emission for the resulting check-in.

## Risks / Trade-offs

Tally dates are immutable. Resolve conflicting completion dates against the winning source and retract stale entries rather than moving a tally in place. Test replay, undo and independent additions together. No dependency or container change.
