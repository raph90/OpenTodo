## 1. The field and the rule

- [x] 1.1 Declare `project.sector` (`kSector`, default `""`) in `internal/sync/ops.go`; regenerate the op schema
- [x] 1.2 Test first: `sector.Range` gives a week's, month's and quarter's first and last day (`internal/sector`)
- [x] 1.3 Test first: `projectdates` spans a project by its dates, else its sector; a month fits a quarter parent, the next month does not; the reason names the period
- [x] 1.4 The same in `web/src/lib/projectDatesRule.ts` (vitest beside it)

## 2. Writes

- [x] 2.1 Test first: REST PATCH and dates-check accept a period, null and "", refuse `next month` with `invalid_input` (`internal/httpapi`)
- [x] 2.2 Test first: MCP `create_project` and `update_project` take `sector`, `list_projects` returns it (`internal/agenttools`, goldens updated)
- [x] 2.3 `setProjectDates` writes `sector` with the dates, one undo step

## 3. The app

- [x] 3.1 Test first: Dates… offers Planned for while Time sectors is on or the project has one, saves the period, clears it
- [x] 3.2 Test first: the header reads the sector when the project has no dates
- [x] 3.3 Test first: the roadmap bar of an undated project spans its period
- [x] 3.4 Shots of Dates… and the roadmap at 1280 and 390 px, light and dark

## 4. Docs

- [x] 4.1 Guides (project dates, time sectors), `docs/api.md`, changelog fragment, `fork/CHANGES.md` row; `make docs`
