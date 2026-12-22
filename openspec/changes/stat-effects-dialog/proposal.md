## Why

The effort stat page shows an entire editor before “What moved it”, even when the owner just wants to read the stat. Open the editor only when the owner chooses “Effects”.

## What Changes

- Replace inline effect controls with an “Effects” button on desktop and phone.
- Keep the current add, edit and remove actions together in a modal.
- Leave “Held by” on measured stats, composite members and scoring unchanged. This fork request has no matching ROADMAP.md item.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `stats`: Manage effort effects in a modal instead of inline. Its delta also carries `stat-score-sort`'s ordering wording for both requirements it touches, so either change can archive first.

## Impact

The web stat page, its interaction tests and the Stats guide change. No new dependencies, API, environment variables or op changes.
