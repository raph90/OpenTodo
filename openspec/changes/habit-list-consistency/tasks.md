# Tasks

For each fix, run the focused regression with `npm test` in `web/` before and after the change. Include the changelog fragment and fork record in that commit.

## 1. Filter lists

- [x] 1.1 Bind display and drop state. Test saved and draft filters, including a childless habit grouped by project.

## 2. Upcoming

- [x] 2.1 Exclude represented entries before Today allocation. Test a one-slot limit and stable allocation under duration and query filters.
- [x] 2.2 Allow eligible personal ordering. Test viewer reordering and denial of shared date and project edits.
- [x] 2.3 Bind keyboard selection. Test the current row and highlight when moving onto and off a habit.

## 3. Phone summary

- [ ] 3.1 Resolve each mark for today. Test skipped and failed marks beside a kept habit and verify the count.

## 4. Amount goals

- [ ] 4.1 Clear today's other open entries with the check-in. Test partial amounts, completion, another date and Undo in `habitActions.test.ts`.

## 5. Integration

- [ ] 5.1 Verify the combined web changes with `npm run build` in `web/`, `make ui-lint`, `make docs` and `make docs-check`.
