# Tasks

## 1. Filter lists

- [x] 1.1 Add failing Vitest cases for draft and saved filters: paired matches, an entry matching alone, selection, viewer access, boards and Habits off. Run the focused tests and confirm the missing behavior.
- [x] 1.2 Consolidate matching records before nesting and folding. Check that grouped counts, keyboard navigation and Select All exclude hidden records without changing query evaluation.
- [x] 1.3 Reuse the project habit row in both result lists. Verify check-in, menu, selection, nested folds and saved order with focused Vitest tests, including project and label regressions.
- [x] 1.4 Update the habits guide, add a changelog fragment and a middle row in `fork/CHANGES.md`. Run `make docs` and `make docs-check`.

## 2. Integration checks

- [x] 2.1 Run focused `npm test` and `npm run build` in `web/`, ESLint on touched files, `make ui-lint` and `make bundle-budget`.
- [ ] 2.2 Validate both lists in an approved Edge session at 1280 and 390 px, light and dark. Check keyboard and touch selection, menus, read-only access, Habits on and off, empty results, console errors and failed requests. Capture before and after screenshots.
