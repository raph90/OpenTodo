# Tasks

## 1. Explain the settings

- [x] 1.1 Test that creating an Average goal offers the correct hint at each field, and that choosing a stat removes both. Run `npx vitest run src/app/goals/goalAverage.test.tsx` in `web` and see the new test fail for missing help.
- [x] 1.2 Add two translated hints to the goal form. Repeat the test, including `src/ui/Field.test.tsx`, and confirm both pass. Run `node scripts/i18n/extract.mjs --write` and verify only the English message list changed.
- [x] 1.3 Add a changelog fragment and a row in the middle of `fork/CHANGES.md`. Confirm each describes the hints, not a change to the calculation.

## 2. Verify the form

- [x] 2.1 Check hover, focus and tap on the actual form or report the blocker. **Not browser-validated:** the required `drive-edge-page` skill was unavailable.
- [x] 2.2 Verify the web build with `npm run build` in `web` and the archived change with `make docs` and `make docs-check`.
