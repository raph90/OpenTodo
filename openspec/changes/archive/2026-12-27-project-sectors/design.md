## Context

Project dates (project-dates) are two floating dates with a rule shared by `internal/projectdates` and `web/src/lib/projectDatesRule.ts`: start on or before deadline, a sub-project inside its parent. Time sectors (time-sectors) are a task field with a Go twin (`internal/sector`) and a web twin (`web/src/lib/sectors.ts`, `sectorNames.ts`) sharing vectors.

## Decisions

### D1. One field, the task's kind
`project.sector` is declared with the task's kind (`kSector`, default `""`), so sync, the schema and validation are the task field's. Not content; not end-to-end encrypted, like the dates.

### D2. Dates and sector together (owner, 27 December 2026)
Both can be set. Nothing clears the other: the person may plan "March" and later fix 3 to 28 March. Where the two disagree the dates win; the sector is not checked against them.

### D3. The span
A project's span is its dates as today (one date alone spans that day); with no dates, its sector's first and last day; with neither, it has no span and always fits. A parent bounds by the same span, side by side: a parent with only a deadline bounds the end only, a parent with only a sector bounds both ends by its period. The refusal names the parent's dates, or its period ("Q1 2027, 1 Jan – 31 Mar").

### D4. Where it is set
Dates… is where a project is placed in time, so the choice sits there, under the two dates, as a select: none, the six relative choices with their periods, then later weeks, months and quarters (`sectorChoices`, `laterPeriods`), plus the stored period when it is none of them. Offered while Time sectors is on, or while the project has a sector, so it can always be cleared.

### D5. The roadmap
`projectRow` gives the timeline the dates, or the sector's first and last day as start and deadline when the project has no dates, so the bar covers the period. A drag or resize writes dates (the timeline's own write); the sector stays, and from then the dates place it (D2).

### D6. Surfaces
The REST project body and `dates-check` accept `sector` (a period, or null or "" to clear; anything else is `400 invalid_input`). The MCP `create_project` and `update_project` accept it with the same rule and `list_projects` returns it, `null` when none.
