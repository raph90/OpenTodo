## 1. Goals

- [x] 1.1 Test existing relationship weights and reparenting in `web/src/lib/goals.test.ts`. Make both weight editors use relationship data.
- [x] 1.2 Test inline save, Escape, concurrent edits and source-only management in the goal history tests. Keep shared entries and goal-owned entries distinct.

## 2. Habits

- [x] 2.1 Test an overdue check-in on an unscheduled day in `web/src/lib/habitActions.test.ts`, including Undo.
- [x] 2.2 Test the combined form in `web/src/app/habits/habitTargets.test.tsx`: below-target additions, blank fields, invalid or inaccessible readings, cancel, no second prompt and a single Undo.

## 3. Verify the release merge

- [x] 3.1 Run the focused habit, goal and sidebar tests; distinguish unrelated merge failures. Check staged changes for conflict markers.
- [ ] 3.2 Release owner: run web tests and the web build after the merge resolves. Generate docs at the end and validate the changes before archiving.
