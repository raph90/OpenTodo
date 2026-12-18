# Tasks

## 1. Stat source editor

- [x] 1.1 Extend the stat editor tests first: filter a long task list, navigate matches, select with Enter, dismiss with Escape, and verify only “Add” writes the chosen ID. Watch the new test fail against the native select.
- [x] 1.2 Replace the editor's source select with the shared picker. Preserve the empty choice, source eligibility, and trigger reset. Run the tests for effects and holds in `web/src/app/goals/stats.test.tsx`, retaining their saved-rule assertions.

## 2. Validation and records

- [x] 2.1 Update the fork ledger, changelog and relevant docs. Extract any new English strings; check `make docs`, `make docs-check` and `make i18n-check`.
- [x] 2.2 Check changed web files with ESLint, run `make ui-lint`, and build with `npm run build` in `web`. Check the import budget with `make bundle-budget`. With browser consent, check the picker at phone and desktop widths in both themes; otherwise record the blocker.
