## Context

Sub-projects nest through `parent_id`. Tasks already have floating `start` and `deadline` dates; projects had none.

## Goals / Non-Goals

**Goals:** dates on projects, one rule enforced on every write path, shown on the project page.
**Non-Goals:** the roadmap of sub-projects and the all-projects timeline (stages 2 and 3), moving children when a parent's dates change.

## Decisions

- **D1 Two floating dates.** `start_date` and `deadline` are `YYYY-MM-DD` or null, like a task's. Either may be set alone.
- **D2 The rule, one function per side.** A project's span is [start or deadline, deadline or start]; it fits a parent when that span sits within the parent's set sides. An undated project always fits; an undated parent bounds nothing. `internal/projectdates.Check` (Go) and `datesProblem` (TypeScript) return the first problem: start after deadline, outside the parent, or leaving out a sub-project. Checking children too means shrinking a parent past a child is refused rather than leaving the child outside.
- **D3 Refuse on writes, keep what syncs.** REST and MCP check before applying; the app checks in `setProjectDates` before `mutate`. Sync never rejects an op (two devices may each make a valid edit that together break the rule), so a stored violation is shown, not repaired: the header says "Outside its parent's dates".
- **D4 Moving a project.** A move under a parent whose dates do not hold the project is refused through REST and MCP, since the rule is checked for any project write that changes `parent_id` or a date.
- **D5 UI.** "Dates…" in the settings group of the project menu (owner and admins), a two-field dialog with the refusal under the deadline; the dates as a button in the header's lead line.

## Risks / Trade-offs

- A move in the app through drag and drop is not checked in this stage; the flag shows the result. Stage 2's roadmap makes violations visible where they matter.
