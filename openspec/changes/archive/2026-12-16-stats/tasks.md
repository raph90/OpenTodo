# Tasks

## 1. Data

- [x] 1.1 The `stat` entity and the `effect` fields `trigger`, `threshold` and `cap` (D1, D2) in `internal/sync/ops.go`; `collections.go`, `uniqueIDs`, personal scope, export and trash; regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, `go test ./internal/httpapi -run TestV1SurfaceIsAdditive -update`, `UPDATE_OPENAPI=1 go test ./internal/httpapi -run TestOpenAPIDescription`; `go test ./internal/sync ./internal/httpapi` passes
- [x] 1.2 Web types, Dexie table and readers for `stat` and the new effect fields (`types.ts`, `db.ts`, `localData.ts`, `ops.ts`); a deleted stat's effects are hidden and come back on restore; `npx vitest run src/lib/db src/lib/ops` passes

## 2. The calculation

- [x] 2.1 `statLevel.vectors.json` with the spec's scenarios as cases (levels: one pizza 47.0 then 47.9, lasts 48.8 / 46.9 / 45.7, two pizzas a week 38.0, the clamp at 100, default and moved bands; points: chocolate −2.25, missed call, skipped day, cap +8, overdue −3, Inbox over 20, Water half target +2, trashed task; summaries over 1, 4 and 12 weeks), with a two-year cost test in each language; listed in `docs/contracts.md`
- [x] 2.2 `statLevels` and bands in `web/src/lib/statLevel.ts` and `internal/stats` (D3); the level vectors pass in `npx vitest run src/lib/statLevel` and `go test ./internal/stats`
- [x] 2.3 `statPoints` for activities, habits (done, tiny with the half fallback, missed, amount-scaled, skipped nothing), tasks, labels and projects (done, overdue with sub-projects), measures (over, under) and caps, on logical days, in both; the points vectors pass in both
- [x] 2.4 `statSummary` (level, band, change over 1, 4 or 12 weeks, what moved it by day, drift) in both; vectors for the summary pass in both
- [x] 2.5 `statActions.ts`: `createStat`, `updateStat`, `deleteStat` (Undo toast; stats keep the order they were made in, reordering is a later change), and effect add, edit and remove for stat targets; tests: Undo restores a stat, the form refuses bands out of order, a new stat reads 50 and OK

## 3. Screens

- [x] 3.1 The Goals space switch gains Stats; tab stored per device; routes `/goals/stats` and `/goals/stats/<id>`; the 1/4/12-week period moves to the space and is shared with Measures (D4); test: switch, reload, Stats shows, the period carries across
- [x] 3.2 `useStatsModel` and `StatsTab`: rows with icon, title, level, band, change and sparkline in the owner's order, New stat, empty state with the guide link; tests: Nutrition Good +4 and Focus Bad, empty state
- [x] 3.3 `StatPage`: level, band, change, chart with band stripes (`GoalChart` option), Effects section with `StatEffectsEditor` (sources, triggers, points, threshold, cap), What moved it by day with the drift line, Edit (`StatForm`) and Delete in the menu; tests: Friday Pizza ×2 −6, add "#admin overdue −1, cap −5"
- [x] 3.4 The activity `EffectsEditor` lists stats with "points a serving"; test: add "−3 Nutrition" to Pizza and log one
- [x] 3.5 Stories for `StatsTab`, `StatPage`, `StatForm` and `StatEffectsEditor`; `make ui-lint`; `make shots` of the Stats tab and a stat's page at 1280 and 390, light and dark; ui-reviewer findings fixed; chrome stays 2 rows and one vertical scroller (`budget.json`)

## 4. Assistant, REST, CLI

- [x] 4.1 MCP `list_stats` and `stat_summary` (D5), reads, in `notInApp`; goldens and tool counts updated; tests: summary matches the page, name refused on an encrypted account; `go test ./internal/agenttools ./internal/mcp` passes
- [x] 4.2 REST `GET /api/v1/stats` and `GET /api/v1/stats/{id}` in `internal/httpapi/stats.go` with the signed-in policy and OpenAPI examples; tests: list with weeks=1, no session 401, unknown id 404, weeks=3 400; `go test ./internal/httpapi` passes
- [x] 4.3 `ot stats` and `ot stats <name|id>` with schemas and goldens; `ot mcp --decrypt` opens stat titles; `go test ./internal/cli` passes

## 5. Docs and checks

- [x] 5.1 `docs/stats.md` and `docs/goals-stats-measures.md` (D6), each under 600 words; one line each in `goals.md`, `habits.md`, `activities.md`, `mcp.md`, `cli.md`; `api.md` rows; test: `?` on the Stats tab opens the guide; `make docs` and `make docs-check` pass
- [x] 5.2 Changelog fragment `changelog.d/Added/stats.md` and a `fork/CHANGES.md` row; `node scripts/i18n/extract.mjs --write`
- [x] 5.3 `npm test` and `npm run build` in `web/`, `go test ./...`, `make check` pass
