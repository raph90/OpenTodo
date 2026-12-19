# Tasks

## 1. REST occurrence writes (173cd995)

- [x] 1.1 Add failing cases in `internal/httpapi/activity_links_test.go` for POST, DELETE, checklist resets, final habit dates and backdated completions. Verify manual logs survive.
- [x] 1.2 Batch linked changes under the tally lock. Run `go test ./internal/httpapi -run ActivityLink` and record the fix in the changelog and fork table.

## 2. Overdue habits (9847db84)

- [ ] 2.1 Reproduce mismatched dates for plain and amount goals in Go tests. Use the activity date in reverse planning. Check `go test ./internal/habits ./internal/agenttools -run 'Overdue|ActivityLink'` and update the changelog and fork table.

## 3. Draft state (7ce33f4b)

- [ ] 3.1 Test completion followed by reopening, proposed tallies and proposed instances. Overlay draft state and run `go test ./internal/agenttools -run ActivityLink`.
- [ ] 3.2 Test generated dates through follow-ups, including invalid input. Preserve validated dates and run `go test ./internal/assistant ./internal/agenttools -run 'OpenProposal|LinkedDates'`.
- [ ] 3.3 Verify Apply then Undo with a second contributor in `taskActivityLinks.test.ts`. Update the changelog and fork table.

## 4. Split days (0346b475)

- [ ] 4.1 Test both devices correcting a split goal, including final days and inactive links. Reconcile Undo and Redo under the tally lock. Verify `npx vitest run src/lib/activityLinks.test.ts`.
- [ ] 4.2 Test legacy dates and both participation choices after 19 unrelated changes. Preserve active contributions past history expiry. Verify `npx vitest run src/lib/taskActivityLinks.test.ts` and update the changelog and fork table.

## 5. Moved logs (a3db3bc2)

- [ ] 5.1 Test task and habit retractions after moving a log, preserving manual entries through Undo. Keep source identity and verify `npx vitest run src/lib/activityActions.test.ts src/lib/taskActivityLinks.test.ts`. Update the changelog and fork table.

## 6. Distinct items (c0f0db40)

- [ ] 6.1 Test both proposal paths at the limit with repeated habit edits, then reject one extra item and check `in_proposal`. Run `go test ./internal/assistant -run ProposalLimit`. Record coverage without claiming a new limit.

## 7. Integration

- [ ] 7.1 Verify `npm test` and `npm run build` in `web`, then `go test ./...` from the root.
- [ ] 7.2 Run `make docs`, `make docs-check` and `make check`. Confirm strict OpenSpec validation after archive.
