# Tasks

For each group, run its regression tests before and after the fix. Include a Fixed
fragment and fork ledger entry in the same commit. Check the staged diff.

## 1. Icon heading (20110ece)

- [x] 1.1 Use the header's leading slot. Test long phone headings and sticky text after scrolling in `goalIcons.test.tsx`.

## 2. Average unit (db667efe)

- [x] 2.1 Preserve the submitted unit on leaving Values. In `goalAverage.test.tsx`, reopen both source choices and test a concurrent unit edit.

## 3. Undated goal (3b080f2a)

- [x] 3.1 Default only new goals to today. Test a blank date, icon-only save and explicit today in `goalIcons.test.tsx`.

## 4. Explicit navigation (0312d979)

- [ ] 4.1 Prioritize explicit tabs. Test copied routes, shell replacement and reselecting a tracker destination without saving it.
- [ ] 4.2 Guard deletion completion. In `goalsNavigation.test.tsx` verify both staying on the goal and going Back before completion.

## 5. History and preferences (499fc19d)

- [ ] 5.1 Test direct visits, trailing slashes, overlays and task query removal. Keep each entry's tab through Back and Focus.
- [ ] 5.2 Read fresh preferences across windows. Test failed writes and the real Settings leave guard with Cancel and Discard.
- [ ] 5.3 Verify rapid Back twice cancels stale Settings transitions. Test drawer Back and two Right presses across frames.
- [ ] 5.4 Clear each list's creation state on departure; test Back and Forward for all three desktop forms.
- [ ] 5.5 Clarify history versus saved choices in `docs/goals-stats-measures.md` and run `make docs` and `make docs-check`.

## 6. iPhone Back (93a8fa8f)

- [ ] 6.1 Distinguish same-address lists in shell events. Test Stats to Goals and native Back to Stats without opening the drawer.

## 7. Drawer focus (fe2b6fc2)

- [ ] 7.1 Start from a focused menu button. Verify Goals heading focus after drawer navigation and menu focus on dismissal.

## 8. Integration checks

- [ ] 8.1 Run `npm test` and `npm run build` in `web`, then `make ui-lint` and `make bundle-budget`. Record unavailable device checks separately.
