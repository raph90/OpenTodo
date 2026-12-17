# Tasks

## 1. Habit detail

- [x] 1.1 Add a regression test for today's log row. Check the initial count, a new check-in, and absence from the history tile. Watch it fail before changing the page.
- [x] 1.2 Move the amount to the existing log row and verify the regression passes. Preserve period summaries and other habits' log actions.

## 2. Documentation and checks

- [x] 2.1 Update the habits guide, fork ledger and changelog. Run `make docs` and `make docs-check`.
- [x] 2.2 Check the affected tests, ESLint and `make ui-lint`. CI covers `npm test` and `npm run build` in `web/`.
- [ ] 2.3 Verify the log row at phone and desktop widths. Awaiting approval to connect to Edge.
