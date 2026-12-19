# Tasks

## 1. Goal icons

- [x] 1.1 Add focused form and display tests in `web/src/app/goals` and watch them fail with `npx vitest run src/app/goals` in `web`.
- [x] 1.2 Connect the catalogue picker to the goal form. Verify create, replace, cancel, clear and unrelated edits in the form tests.
- [x] 1.3 Render the icon in active and completed lists, the sidebar, the goal page and trackers. Verify titles and progress with and without icons in the display tests.
- [x] 1.4 Update `docs/goals.md`, add a changelog fragment and a row in the middle of `fork/CHANGES.md`. Run `make docs` and `make docs-check`.

## 2. Integration checks

- [x] 2.1 Run focused Vitest and ESLint checks, `make ui-lint` and `make bundle-budget`. Check `npm test` and `npm run build` in `web` before release.
- [ ] 2.2 Manually check selection and removal in the browser with keyboard and pointer, long titles at 390 and 1280 px, light and dark themes, offline reload and convergence after sync. Run `make check` before marking the last task complete.
