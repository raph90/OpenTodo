# Tasks

## 1. Stats order

- [x] 1.1 Add a regression in the Goals stats tests that starts in default order, toggles score sorting, checks both root groups and nested members, then restores default order. Check that zero beats no reading, ties stay stable, and the chart and fold choices survive. Watch it fail before implementation.
- [x] 1.2 Implement stable sibling ordering in `web/src/lib` and wire the existing Stats menu to the optional device preference. Run the focused Vitest suite and ESLint on changed files. Confirm the empty state still renders and the choice survives reopening the tab.
- [x] 1.3 Document the menu choice in `docs/stats.md`, add the changelog fragment and fork ledger row, then run `node scripts/i18n/extract.mjs --write`, `make docs` and `make docs-check`. Verify that only the English message inventory changes among catalogs.

## 2. Integration checks

- [ ] 2.1 Run `make ui-lint`; record browser checks only with consent. Check the existing menu at desktop and phone widths without adding a row above the list. Use the fork’s focused checks locally; full frontend CI includes `npm test` and `npm run build` in `web`.
