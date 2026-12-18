# Tasks

## 1. Mixed panel references

- [x] 1.1 Test and implement adding, removing and reordering typed item references alongside bare view IDs. Cover offline writes, duplicate items, the combined six-panel limit and removing an unavailable item without affecting its neighbours in the web view tests.
- [x] 1.2 Cover mixed references in REST validation and export. Verify inaccessible or invalid additions are rejected without disclosing names and legacy dashboards still pass the focused `internal/httpapi` tests.

## 2. Dashboard editor and cards

- [x] 2.1 Resolve visible items and their values from local data. Test all five kinds, zero versus absent data, disabled features and projects outside the dashboard workspace.
- [x] 2.2 Extend the dashboard picker, arrange list and grid; test adding a card, opening its detail with a keyboard and reordering it beside a task view. Extend `dashboardDrop.test.tsx` to prove that item cards never accept drops.
- [x] 2.3 Update dashboard help, the fork ledger and the changelog fragment. Extract English messages with `node scripts/i18n/extract.mjs --write`; verify with `make docs` and `make docs-check`.
- [x] 2.4 Add a mixed dashboard story. With browser consent, check 1280 and 390 px in light and dark; otherwise report that visual validation remains outstanding.

## 3. Integration

- [x] 3.1 Run focused web and Go tests, changed-file lint, UI lint, and the web build. Record exact outcomes and any broader checks left to CI (`npm test`, `npm run build` in `web/`, `go test ./...`).

## Verification

- Web: `vitest run src/app/dashboardDrop.test.tsx src/app/ruleEditor.test.tsx src/lib/views.test.ts src/proposals/proposals.test.ts` passed (69 tests). ESLint passed on the changed TypeScript sources and story. `npm run build` passed.
- Server: `go test ./internal/httpapi -run 'Test(DashboardItemReferences|View|ExportIncludesViews|OpenAPIDescription)' -count=1` and `go test ./internal/sync -run TestGeneratedOpSchema -count=1` passed.
- Repository: `make docs docs-check i18n-check ui-lint`, `make bundle-budget`, and `openspec validate dashboard-item-panels --strict` (1.13.2) passed.
- Not browser-validated: no browser session was approved. Full `npm test` and `go test ./...` were not run.
