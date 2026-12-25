# Tasks

## 1. Gesture and selection

- [x] 1.1 Cover 47, 48, 60, 95, 96 and 100 px right releases, reverse travel, cancellation, scroll, edge navigation and mirrored directions in rowSwipe tests. Verify long right swipe still completes and offers Undo.
- [x] 1.2 Wire TaskRow and RowSwipe to the existing selection path. Test a subtask swipe, second tap, clearing selection, no synthetic click, viewer restrictions, offline operation and no writes.
- [x] 1.3 Update Select, Complete and Schedule feedback, haptics, cue, menu alternatives and accessibility mapping. Run `npm test` and `npm run build` in web.
- [x] 1.4 Align native task lists. Verify short selection, long scheduling and further taps in Today and Inbox with native screens enabled and disabled.

- [x] 1.5 Integrate Activities selection from activities-select without disturbing its original worktree. Test swipe selection, multi-row actions and no accidental logging.
- [x] 1.6 Connect Notes, All projects and every other multi-select list. Test long pulls without Schedule, normal taps and horizontal scrolling with web tests.

## 2. Verification

- [x] 2.1 Update gesture help, translations and changelog. Run `make docs` and `make docs-check`.
- [x] 2.2 Use `make preview` and `make shots` to check 390 and 1280 in light and dark before and after. Run `make check`.
- [x] 2.3 Archive and run `make docs`, `make docs-check` and `openspec validate --all --strict`.
