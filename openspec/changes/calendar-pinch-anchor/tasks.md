# Tasks

## 1. Keep the first midpoint

- [x] 1.1 In `calendarZoom.test.tsx`, start with a scrolled grid and simulate a symmetric spread in Day and Week. Model the gutter top as the grid scrolls. Show that the original minute drifts when each finger move gets its own redraw. Compare with both moves in one redraw.
- [x] 1.2 Keep the initial anchor in `useGridZoom.ts` as described in decisions 1 and 2. Test a final move followed immediately by release and a fresh pinch at another time after release or cancellation. From `web/`, pass `npx vitest run src/app/calendarZoom.test.tsx src/lib/gridScale.test.ts`.
- [x] 1.3 Clarify the starting midpoint in `docs/calendar-add-and-colour.md` and update the existing “Calendar zoom” row in `fork/CHANGES.md`. Verify with `make docs` and `make docs-check`.

## 2. Preserve the finger's hold

- [x] 2.1 In `habitBlock.test.ts`, show the hold fails when a mouse or pen presses elsewhere or presses and releases on another habit block. Check that only the original touch can complete the hold. Keep the second-finger test.
- [x] 2.2 Filter unrelated events in the window listener, `noteHold` and `stillHold`. From `web/`, pass `npx vitest run src/app/calendar/habitBlock.test.ts src/app/calendarZoom.test.tsx`, including the existing no-drop test.
- [x] 2.3 Add `changelog.d/Fixed/calendar-pinch-anchor.md` and verify that it describes both fixes without claiming new wheel or drag behavior.

## 3. Integration checks

- [ ] 3.1 On a real iPhone in Safari, spread and close fingers around a visible hour in Day and Week. Check that the hour stays put, a pinch on a habit opens no menu and one finger still scrolls. Record device, OS, browser and results. Unverified.
- [ ] 3.2 Repeat 3.1 on a real Android phone in Chrome. Record device, OS, browser and results separately. Unverified.
- [ ] 3.3 With `TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8`, pass `npm test` and `npm run build` in `web/`. Run `make ui-lint` and `make check` at the repository root before marking the change complete.
