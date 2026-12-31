# Tasks

## 1. History boundary

- [x] 1.1 Add failing cases to `web/src/lib/habits.vectors.json` and both readers. Demonstrate a missing past day, unchanged legacy history, an off-day, a split and a graduation gap with `go test ./internal/habits` and `npx vitest run src/lib/habits.test.ts` in `web/`.
- [x] 1.2 Add the nullable date to `internal/sync/ops.go` with its field documentation and test concurrent edits, null, omission and export. Run `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, then rerun without the flag.
- [x] 1.3 Apply the history boundary to Go and TypeScript readers and log validation. Run the shared cases for daily, timed, avoidance, target, amount and instance histories, including a day-start crossing. Verify the existing overdue exceptions remain unchanged.
- [x] 1.4 Extend the habit guides with missed versus clean days and clearing an explicit start. Run `make docs` and `make docs-check`.

## 2. Existing interfaces

- [x] 2.1 Write failing tests for task create/edit, habit reads and dated logging in `internal/agenttools` and `internal/httpapi`. Verify invalid dates, read-only scope and an inaccessible lineage root produce no partial write.
- [ ] 2.2 Implement the existing REST and MCP fields and update their documentation. Check authorized backfill and preserved next occurrence with `go test ./internal/agenttools ./internal/httpapi ./internal/mcp` after `make web`.
- [ ] 2.3 Update the separate contract with `go test ./internal/httpapi -run TestV1SurfaceIsAdditive -update`. Inspect additions and rerun without `-update`; verify `go test ./...` and `make docs-check`.

## 3. Form and history

- [ ] 3.1 Draw both `Proposals/habit-start-date` stories. Run `make proposal-shots NAME=habit-start-date`, show both themes at 390 and 1280 px and record the maintainer's selection before changing the form.
- [x] 3.2 Add failing form and `habitActions.test.ts` cases for create, convert, edit, clear, Cancel and Undo. Verify a date-only save leaves reminders and scheduling fields unchanged, including when editing a later piece.
- [ ] 3.3 Implement the selected form with `t()` and run `node scripts/i18n/extract.mjs --write`. Check keyboard operation, history grid and phone board. Run `make ui-lint`, focused ESLint, `npm test` and `npm run build` in `web/` for the npm commands.
- [x] 3.4 Verify the updated guides and decision record, add the fork difference in the middle of `fork/CHANGES.md` and a changelog fragment. Run `make docs` and `make docs-check`.

## 4. Integration

- [ ] 4.1 Verify a pre-existing dated activity joins the rolling rate only after a full backfilled check-in. Compare web and MCP after sync; Undo must preserve the log. Check an offline conflict and an older client editing an unrelated field.
- [ ] 4.2 Capture before/after shots via `make preview` and `make shots` at both widths and themes. Run `openspec validate habit-start-date --strict` and `make check` before closing, with security review for sensitive paths.
