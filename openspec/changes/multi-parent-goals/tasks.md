# Tasks

## 1. Relationships

- [x] 1.1 Add failing fixtures for two parents, old weights without membership, duplicate links and concurrent cycles. Implement the shared relationship index and verify identical results in both replay orders.
- [ ] 1.2 Add the contribution flag to `goal_link`, document it in `docs/api.md` and regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema` and `go test ./internal/httpapi -run TestV1SurfaceIsAdditive -update`. Check owner isolation and export round trips. Run `make web` and `go test ./...`.
- [x] 1.3 Test `goalActions` before implementing pair edits. Confirm changing one weight or removing one parent leaves other links and check-ins intact. Verify date clamping only for an unshared legacy parent.

## 2. Scores and navigation

- [x] 2.1 Extend goal evaluation and chart fixtures before wiring readers. Verify 75% and 50% for the two parents, a common ancestor at 62.5%, different periods and unchanged results for existing goals. Compare all exposed readers.
- [x] 2.2 Extend `goalsTree.test.tsx` and sidebar tests. Show Run under both parents, check folding and keyboard navigation, and verify one tracker, one history and one completed row.
- [ ] 2.3 Compare both editor options in `Proposals/multi-parent-goals` using `make proposal-shots`. Record the selected layout in `docs/design-decisions.md` before implementation.
- [ ] 2.4 Extend `metricHistory.test.tsx` and goal form tests. Link from "Breakdown" and manage multiple parents from the child. Verify keyboard use, cycle refusal, cancel, unlink and separate weights. Run `npm test` and `npm run build` in `web`.
- [x] 2.5 Update `docs/goals.md`, `fork/CHANGES.md` and `changelog.d/Added/multi-parent-goals.md`. Extract English strings with `node scripts/i18n/extract.mjs --write`. Run `make docs`, `make docs-check` and `make ui-lint`.

- [x] 2.6 Show inherited plan items and score each once. Test nesting, shared paths, checking off, removal and unlinking in `goalPlan.test.ts` and the goal plan UI tests. Update the guide.
- [x] 2.7 Show dates on subproject rows. Test both, either and neither date plus navigation in `subProjects.test.tsx`. Update the project guide.

## 3. Integration

- [x] 3.1 Link the same goal to different parents offline on two devices. Reconnect, compare both views, then change one deadline and verify the other score and child dates stay put.
- [ ] 3.2 Check light and dark at 390 and 1280 px with `make preview` and `make shots`. Verify `openspec validate multi-parent-goals --strict` and `make check`.
