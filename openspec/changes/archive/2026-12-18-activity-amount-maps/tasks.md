# Tasks

## 1. Daily amounts

- [x] 1.1 Write failing tests for calendar boundaries, neutral days and shades by amount. Implement the projection and run its Vitest file.
- [x] 1.2 Extend `activities.test.tsx` first to check both maps against History, including accessible dates and units. Add the component to `ActivityPage` and run the tests.
- [x] 1.3 Regenerate English messages with `node scripts/i18n/extract.mjs --write`. Update the Activities guide, fork ledger and changelog. Run `make docs` and `make docs-check`.

## 2. Integration

- [x] 2.1 Run `npm test` and `npm run build` in `web`, then `make bundle-budget` and `make ui-lint` at the root. Check phone and desktop layouts in light and dark when browser access is available.

Verification used the focused activity tests. Browser access was unavailable, so the layouts still need visual review.
