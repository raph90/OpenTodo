# Tasks

## 1. Independent visibility scopes

- [x] 1.1 Test hiding occurrences and series from Today offline, including inline event rows, without an outbox write. Test independent restore in both orders in the Today and account visibility suites.
- [x] 1.2 Wire the popover and Today's menu to the two stores. Verify the hide, restore and Undo labels identify the scope and that other views ignore the device filter.

## 2. Calendar and rows

- [x] 2.1 Preserve anchored zoom, reset and drag protection, and verify both sets of `calendarZoom.test.tsx` cases with the time before the drag title.
- [x] 2.2 Verify compact time cells with hidden deadlines and project day parts in `rowGrid.test.tsx`. Run the slot, habit and event edit suites against the merged calendar.
- [ ] 2.3 Hand off changed English strings for catalog extraction. Run `npm test` and `npm run build` in `web/` when the entire release merge is resolved.
