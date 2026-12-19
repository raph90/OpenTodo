# Tasks

## 1. Upcoming with Today

- [x] 1.1 Add failing focused tests for today's check-in, selection, moved records and future task controls. Confirm failures in Vitest before changing behavior.
- [x] 1.2 Apply the date and filter checks in the shared model and renderer. Verify desktop and phone rows, permission guards, disabled switches, projections and project regressions with focused `npm test` in `web/`.
- [x] 1.3 Explain the date boundary in `docs/upcoming-with-today.md`, add a changelog fragment and a middle row in `fork/CHANGES.md`. Run `make docs` and `make docs-check`.

## 2. Integration checks

- [x] 2.1 Run ESLint on touched files, `make ui-lint`, `npm run build` in `web/`, `make bundle-budget` and strict OpenSpec validation.
- [ ] 2.2 In an approved Edge session, verify today's habit controls and future tasks at 1280 and 390 px in light and dark. Check menus, keyboard selection, filters, console errors and failed requests. Capture before and after screenshots.
