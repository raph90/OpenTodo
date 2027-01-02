# Tasks

## 1. Synced settings and calculations

- [x] 1.1 Add failing sync tests for defaults and offline edits, then extend the stat schema. Regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema` and verify `TestV1SurfaceIsAdditive` after `make web`.
- [x] 1.2 Add shared vectors for zeroes, gaps, partial days, weekly rates, descending endpoints and window expiry. Implement both engines and check `go test ./internal/stats` and `npx vitest run src/lib/statLevel.test.ts` in web.
- [x] 1.3 Wire history and summaries into composites and server reads. Verify missing sources, corrected logs and chart period independence in agent and web tests. Update the API guide and run `go test ./...`.

## 2. Editor and coverage

- [x] 2.1 Test and implement activity selection, rate settings and optional confirmation in the measured editor. Verify keyboard editing, save, reopen and undo offline with component tests.
- [ ] 2.2 Show coverage and rate on the stat page. Update the Stats guide and English messages. Check empty and partial windows at 390 and 1280 px in both themes, then run `make ui-lint`, `npm test` and `npm run build` in web for the npm commands.

## 3. MCP setup

- [x] 3.1 Test and expose activity sections, assignment and editing. Verify creating a daily habit via `create_tasks` and retaining activity history with `go test ./internal/agenttools ./internal/mcp`.
- [x] 3.2 Test and add measured and composite writes and readback. Cover invalid references, cycles, write gates, exclusions, encrypted accounts and undo. Update MCP docs and run `go test ./...`.
- [x] 3.3 Exercise five categories sharing one habit on a fixture through MCP twice. Verify no duplicates, unchanged sibling weights, old logs, matching web scores and rollback. Confirm no live account changes.

## 4. Release checks

- [ ] 4.1 Record the fork difference and changelog fragment. Verify `make docs`, `make docs-check`, `openspec validate rolling-activity-stats --strict` and `make check` before completion.
