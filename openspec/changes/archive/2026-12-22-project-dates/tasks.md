## 1. Model and rule

- [x] 1.1 Add `start_date` and `deadline` to the project op schema and regenerate the schema fixtures
- [x] 1.2 `internal/projectdates`: the rule, with a table test
- [x] 1.3 `web/src/lib/projectDates.ts`: the twin, with unit tests

## 2. Write paths

- [x] 2.1 REST project create and patch refuse violations; test
- [x] 2.2 MCP `create_project` and `update_project` take and check the dates; `list_projects` returns them; goldens updated
- [x] 2.3 `setProjectDates` in the app refuses violations before writing

## 3. Interface

- [x] 3.1 "Dates…" dialog from the project menu
- [x] 3.2 Dates and the clash flag in the project header's lead line; tests

## 4. Docs

- [x] 4.1 Projects, API and MCP guides; OpenAPI regenerated
