## Why

Projects have no dates, so a plan with phases (a launch, its site, its campaign) cannot say when each part runs or is due, and nothing checks that a part fits inside the whole. This is stage 1 of the project roadmap the owner approved on 2026-12-22: the dates and their rule; the roadmap views come next.

## What Changes

- A project gains two optional floating dates, `start_date` and `deadline` (additive op fields).
- The rule: the start is on or before the deadline, and a sub-project's dates sit inside its parent's. An undated parent, or an unset side of it, sets no bound. Edits that break the rule are refused by the app, REST and MCP, each saying why; sync keeps what arrives and the app flags a sub-project outside its parent's dates.
- "Dates…" in the project menu edits them; the project header's lead line shows them.
- REST (`POST`/`PATCH /api/v1/projects`), MCP (`create_project`, `update_project`, `list_projects`) carry the fields.

## Capabilities

### New Capabilities

### Modified Capabilities
- `project-organization`: projects gain a start date and deadline, with the nesting rule.

## Impact

- `internal/sync/ops.go` schema (two additive project fields), new `internal/projectdates` (the rule) and its web twin `web/src/lib/projectDates.ts`.
- `internal/httpapi` project writes, `internal/agenttools` project tools, `docs/openapi.json`.
- Web: `ProjectDatesDialog`, the project menu, `ProjectHeader`.
- Docs: projects, API, MCP guides.
