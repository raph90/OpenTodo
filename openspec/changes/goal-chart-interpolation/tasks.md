# Tasks

## 1. Draw the curve

- [x] 1.1 Add failing geometry tests for uneven dates, a peak, a plateau and repeated dates. Verify that segments hit the original endpoints, stay monotone and remain finite.
- [x] 1.2 Implement pure path construction for the existing projected points until those tests pass. Verify empty, singleton and two-point inputs do not produce a spurious curve.
- [x] 1.3 Use the path for the progress stroke and the top of its fill. Update `goalChart.test.tsx` to assert the three existing observations remain at their dates rather than counting a polyline attribute. Verify the target line, tooltip values and keyboard navigation remain unchanged.
- [x] 1.4 Add the `Changed` changelog fragment and a row in the middle of `fork/CHANGES.md`. Verify both identify the change as visual, not a change to goal values.

## 2. Verify integration

- [x] 2.1 Run focused chart tests with `npm test -- --run` and their file paths, then `npm run build` in `web/`. Run `make ui-lint`, `make docs` and `make docs-check`.
- [ ] 2.2 With explicit Edge connection approval and the chosen profile mode, inspect charts at 1280 and 390 pixels in light and dark. Verify the curve meets the markers and fill, and focus still announces the original readings.
