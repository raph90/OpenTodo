# Tasks

## 1. Activity time

- [x] 1.1 Test and add row and page controls in `activities.test.tsx`. Verify switching timers, manual time, normal logging, the feature switch and no automatic tallies or check-ins.
- [x] 1.2 Test and implement activity navigation from desktop and phone in `timeTracking.test.tsx`. Verify task and Focus behavior remains intact.
- [x] 1.3 Test that deleting an activity stops only its own timer and preserves history. Verify Today, Statistics and CSV count the time.

## 2. Checks

- [x] 2.1 Update the guide, fork changes and changelog. Run `make docs`, `make docs-check` and `make ui-lint`.
- [x] 2.2 Run focused `npm test` and ESLint checks in web, then `npm run build` and `make bundle-budget`.
