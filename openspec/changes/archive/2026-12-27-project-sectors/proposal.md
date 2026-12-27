## Why

Sub-projects get planned before anyone knows their dates: "the kitchen in March", "the launch next quarter". Today a project only takes an exact start date and deadline (project-dates), so a sub-project without them sits on the roadmap with no bar and nothing says when it is meant to happen. Tasks already have time sectors (time-sectors): a week, month or quarter without a day. Projects should have the same.

## What Changes

- A project gets an optional time sector, the additive op field `sector`: an ISO week `2027-W10`, a month `2027-03` or a quarter `2027-Q1`, validated as a task's sector is. Unlike a task's, a project's sector and its start date and deadline can be set together.
- The project-dates rule reads a project's span from its dates, or from its sector's first and last day when it has none. A sub-project's span sits inside its parent's, so a sub-project planned for March fits a parent planned for Q1, and the same refusals and the synced-clash flag apply.
- Dates… gets a **Planned for** choice (This week to Next quarter, later weeks, months and quarters, or none) while the Time sectors switch is on; a stored sector is shown and can be cleared with the switch off too.
- The project header shows the sector as tasks do ("This month", "Q1 2027", "From week 43" once its period has ended). The roadmap draws a project without dates as a bar over its sector's period.
- REST (`PATCH /api/v1/projects/{id}`, `POST /api/v1/projects/{id}/dates-check`), the MCP tools (`create_project`, `update_project`, `list_projects`) and the project JSON carry `sector`.

## Out of scope

- An `ot` command for project dates or sectors: the CLI has none for dates either.
- Carry-over for projects in the planning list: a project's sector does not put it in the calendar's sector groups.
- Checking a project's sector against its own dates when both are set: the dates place it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-organization`: a project's time sector, and the dates rule over it.
