# Tasks

## 1. Keep measure categories through label merges

- [x] 1.1 Add a failing test in `undoCoverage.test.ts` for a mixed batch, duplicate prevention, other labels and one Undo. Verify plain deletion keeps measure assignments.
- [x] 1.2 Include affected measures in the merge plan. In `web/`, run `npm test -- --run src/lib/undoCoverage.test.ts src/lib/labels.test.ts` and `npm run build`.
- [x] 1.3 Update `docs/manage-labels.md`, the fork table and the changelog fragment. Verify with `make docs` and `make docs-check`.
