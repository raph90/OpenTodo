## 1. Data

- [ ] 1.1 Declare `stat.measure_id`, `read`, `fade`, `floor`, `zero`, `hundred` and `effect.holds` in `internal/sync/ops.go`; regenerate the op schema (`UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`); `go test ./internal/sync` passes

## 2. Calculation

- [ ] 2.1 `measuredLevels` in `web/src/lib/statLevel.ts` (estimate, average, latest; hold days from holding effects; per-day records) and its Go twin `stats.MeasuredLevels`; a `measured` section in `statLevel.vectors.json` with every spec scenario, run by `npm test -- src/lib/statLevel` and `go test ./internal/stats`
- [ ] 2.2 Measured summaries (estimate, tested, tested_on or value, moved, drift) on both sides; vectors cover them
- [ ] 2.3 `statActions`: `createStat` takes the kind and measured settings (bands 25/50/75/100 for measured); `addStatHold`; `npm test -- src/lib/statActions`

## 3. Screens

- [ ] 3.1 StatForm: Kind (on create), measure, read, from goal, zero, hundred, floor, fade; test: making Strength from the goal "Squat 90 kg" fills 60 and 90
- [ ] 3.2 StatPage: the estimate line, the chart past 100, Held by, What moved it for a measured stat; StatsTab "No reading"; test: Strength three weeks after a 90 kg test reads "Squat ≈ 82.7 kg (tested 90 kg, 3 weeks ago)"
- [ ] 3.3 Stories for the measured page and form; `make ui-lint`; shots at 1280 and 390, light and dark; ui-reviewer findings fixed

## 4. Surfaces

- [ ] 4.1 `list_stats` and `stat_summary` with measured fields and nullable level; `go test ./internal/agenttools ./internal/mcp`; goldens updated
- [ ] 4.2 `GET /api/v1/stats[/{id}]` with measured fields; OpenAPI examples and v1 surface regenerated; `go test ./internal/httpapi -run Stat`
- [ ] 4.3 `ot stats` and `ot stats <name>` for measured stats; CLI schemas and golden; `go test ./internal/cli -run Stat`

## 5. Docs and checks

- [ ] 5.1 `docs/stats.md` "Measured stats" section (page under 600 words); `make docs` and `make docs-check`
- [ ] 5.2 `changelog.d/Added/stats-measured.md`, `fork/CHANGES.md` row, `node scripts/i18n/extract.mjs --write`
- [ ] 5.3 `npm test` and `npm run build` in web, `go test ./...`, `make check`
