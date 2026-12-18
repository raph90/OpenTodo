# Tasks

## 1. Space name and first tab

- [x] 1.1 Add failing Vitest cases for tab order, first visit, saved tabs, direct links and the new space and feature labels. Run the focused tests to confirm the failures.
- [x] 1.2 Rename the space and setting, default to Stats and preserve saved choices. Verify the focused tests pass and existing detail links still open.
- [x] 1.3 Update the guides, fork record and changelog. Regenerate the English message list and run `make i18n-check` and `make docs-check` after `make docs`.

## 2. Sidebar and drawer links

- [x] 2.1 Add failing navigation tests for link order, active states and remembered selection on desktop and phone. Run them before implementation.
- [x] 2.2 Wire all three links above Active goals, preserving the tree. Verify the navigation tests and `goalsSidebar.test.tsx` pass.
- [x] 2.3 Document the direct links in the guide, fork record and changelog. Run `make docs` and `make docs-check`.

## 3. Integration

- [x] 3.1 Run focused ESLint, focused `npm test` and `npm run build` in web, plus the UI lint and bundle budget checks. Leave full CI to GitHub.
- [ ] 3.2 With browser approval, verify the space switch, sidebar and drawer at 1280 and 390 px in light and dark. Check for clipping and capture before and after screenshots.

Not browser-validated: no approved Edge session. The DOM tests do not verify layout or clipping.
