# Tasks

## 1. Private links

- [ ] 1.1 Test offline sync and ownership for a habit linked to several measures. Implement private link settings through ops, regenerate the op schema, and run `go test ./...`. Verify a shared project's other member receives neither the links nor the readings.
- [x] 1.2 Add the measure picker and optional presets to the habit editor. Test add, edit and unlink, round-trip after reopening, exclusion of automatic measures, and no change to the habit's own value.

## 2. Individual check-ins

- [x] 2.1 Test and implement submission of selected readings in one undoable batch. Cover accepting and changing presets, blank fields, invalid input, read versus counted measures, retry without duplication, and Undo without reversing the check-in.
- [x] 2.2 Offer the same optional fields on web check-in surfaces. Test a daily check-in, two scheduled instances on one day, repeated tallies and a weekly target. Each supported check-in must offer exactly one opportunity; dismissing it writes nothing. Verify that weekly progress and availability do not change.
- [x] 2.3 Update the habit and measure guides, the fork differences table, the English message list and a changelog fragment. Check the guides against the actual form and run `make docs` and `make docs-check`.

## 3. Integration

- [ ] 3.1 Check an offline check-in after reconnecting, confirm both readings appear in measure history, and verify an existing goal still reads the habit's own value. Validate keyboard use and preview the changed screens at phone and desktop sizes in light and dark.
- [ ] 3.2 Run `npm test` and `npm run build` in `web/`, `make check`, and the fork's full pre-PR checks on the current merge base. Record results and attach screen evidence in the PR.
