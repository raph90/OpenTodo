## 1. Data

- [ ] 1.1 Declare `effect.weight` in `internal/sync/ops.go`; regenerate the op schema; `go test ./internal/sync` passes

## 2. Calculation

- [ ] 2.1 `compositeLevels` in `statLevel.ts` and `stats.CompositeLevels` (weighted mean, capped members, left-out members, recursion guard); a `composite` vectors section with the spec's scenarios; `npm test -- src/lib/statLevel` and `go test ./internal/stats`
- [ ] 2.2 `breakdown` on both sides for effort, measured and composite stats; a `breakdown` vectors section whose parts, drift and other add up
- [ ] 2.3 `statActions`: `addStatMember` (refuses loops), `setStatMemberWeight`; `npm test -- src/lib/statActions`

## 3. Screens

- [ ] 3.1 StatForm Composite kind; StatPage Made of and the breakdown line; test: making Health from four members reads their shares and level
- [ ] 3.2 StatsTab: composites first, Over time chart with ticks remembered, an opened row's breakdown; test: ticking two stats shows one chart after a reload
- [ ] 3.3 Habit page rate trend; test: Gym 8 then 12 reads "3 a week, up from 2"
- [ ] 3.4 Stories; `make ui-lint`; shots at 1280 and 390, light and dark; ui-reviewer findings fixed

## 4. Surfaces

- [ ] 4.1 `list_stats` and `stat_summary` with members and breakdown; `go test ./internal/agenttools ./internal/mcp`; goldens updated
- [ ] 4.2 REST with members and breakdown; OpenAPI and v1 surface regenerated; `go test ./internal/httpapi -run Stat`
- [ ] 4.3 `ot stats <name>` breakdown line; schemas and golden; `go test ./internal/cli -run Stat`

## 5. Docs and checks

- [ ] 5.1 `docs/stats.md` "Composite stats and what changed" (under 600 words, or split as D5); habits guide one line on the rate trend; `make docs` and `make docs-check`
- [ ] 5.2 `changelog.d/Added/stats-composite-trends.md`, `fork/CHANGES.md` row, i18n extract
- [ ] 5.3 `npm test` and `npm run build` in web, `go test ./...`, `make check`
