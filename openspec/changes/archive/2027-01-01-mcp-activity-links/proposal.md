## Why

An assistant keeping a food log can connect an activity to a stat, measure or goal, but not to another activity, so "a mince pie counts as a processed sugar occasion" still needs the app. The app's link flow first reviews past logs (match a same-day log, skip, or add); the assistant needs the same review, or it would double-count.

## What Changes

- New MCP tool `link_activities`: links one private activity to another (amount per log, or per `per` units logged), creating or changing the app's own link effect (`activity-activity` id, `activity_link` config).
- Past logs are reviewed as the app reviews them. A log that needs a decision (a same-day log of the target, or an earlier total) makes the call fail with `needs_review`, listing each such log and its candidates, and nothing changes; `past` gives a choice per log: `add`, `skip`, or the id of the target log it already matches.
- A link that would close a cycle, a non-private or unlisted activity, or a non-positive amount is refused.
- `list_effects` shows a link's `per`; `update_effect` refuses a link (use `link_activities`); `remove_effects` removes it as the app does.

## Impact

- `internal/habits` gains the review rows (Go twin of web `reviewRows`).
- `internal/agenttools`: new tool, tool-list goldens, counts. No schema change.
