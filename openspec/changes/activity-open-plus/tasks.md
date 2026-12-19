# Tasks

## 1. Separate opening from logging

- [x] 1.1 Add failing tests in `activities.test.tsx` for opening rows and chips without logging, logging once without navigating and preserving amount gestures.
- [x] 1.2 Make both surfaces use distinct accessible buttons. Run `npm test -- src/app/habits/activities/activities.test.tsx` and `npm run build` in `web/`.
- [x] 1.3 Update the Activities guide, fork table and changelog. Run `make docs` and `make docs-check`.

## 2. Integration

- [ ] 2.1 Validate in a real browser at 1280 and 390 px in light and dark. Check touch targets, keyboard activation, long press, Undo and explicit editors on both screens. Capture before and after shots.
