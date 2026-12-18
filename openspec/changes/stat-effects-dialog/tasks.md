## 1. Effort stat editor

- [x] 1.1 Add modal and focus checks to `stats.test.tsx`. Watch `npm test -- src/app/goals/stats.test.tsx` fail against the inline editor in `web/`.
- [x] 1.2 Open the editor from “Effects” in `StatDetail`. Run the same tests for nested Escape, add, edit, remove and unchanged measured holds.
- [x] 1.3 Reproduce lost Points on Escape in `stats.test.tsx`, then save valid edits on dismissal. Verify that Add drafts are discarded and Escape closes only the top layer.

## 2. Documentation and checks

- [x] 2.1 Update the Stats guide, changelog fragment and fork table. Run `make docs` and `make docs-check`.
- [x] 2.2 Run focused ESLint and `npm run build` in `web/`, then `make ui-lint` and `make bundle-budget` at the root.
- [ ] 2.3 Manually verify the modal in a browser at 1280 and 390 px in light and dark. Check long names, keyboard focus, nested dismissal and touch access to all controls. Capture before and after shots.
