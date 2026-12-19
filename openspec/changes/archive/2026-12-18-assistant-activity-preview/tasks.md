# Tasks

## 1. Review and apply

- [x] 1.1 Add failing device loop tests for linked completion and reopening. Verify no writes before approval and one change per linked effect on confirmation. Cover a server proposal too.
- [x] 1.2 Expand device proposals before review and verify the loop tests pass with the existing item limit.
- [x] 1.3 Document linked changes in the proposal guide, fork changes and changelog. Check with `make docs` and `make docs-check`.

## 2. Shared check-ins

- [x] 2.1 Add a failing regression in `taskActivityLinks.test.ts` for two separate reviewed batches. Check both Undo orders and Redo.
- [x] 2.2 Preserve shared reversal data without regenerating logs. Verify only the final Undo restores prior progress and Redo restores one check-in.

## 3. Integration

- [x] 3.1 Run focused `npm test` and ESLint checks in `web/`, then `npm run build` and `make bundle-budget` for changed imports.
