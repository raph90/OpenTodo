# Tasks

## 1. Show direct members' scores

- [x] 1.1 Extend `web/src/app/goals/stats.test.tsx` to assert the score in each member's row alongside its name and share. Cover an above-target score, zero and no reading. Keep existing weight and share checks. From `web`, watch `npx vitest run src/app/goals/stats.test.tsx` fail before implementing.
- [x] 1.2 Pass computed views into `Members` from the route and `CompositePage` story. Use each member's current level and the detail header's display rule. Rerun the focused test under `TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8` and run `npx eslint` on the changed web files.
- [x] 1.3 Explain score versus share in `docs/stats.md`, add a changelog fragment and a row in the middle of `fork/CHANGES.md`. Verify with `make docs` and `make docs-check`.

## 2. Verify and finish

- [x] 2.1 Check the composite page at 390 and 1280 pixels in light and dark after the user approves browser access. Verify long names leave scores and weight controls visible, or record the permission blocker.
  - Not browser-validated: no browser session or privacy mode was approved.
- [ ] 2.2 Check the web tests and build with `npm test` and `npm run build` in `web`. Archive the completed change, then run `openspec validate --all --strict` and `make docs`. Report exact results.
  - Focused `npm test -- src/app/goals/stats.test.tsx --reporter=dot`: 20 passed. `npm run build` passed. Before archive, `openspec validate --all --strict`: 283 passed. Archive and spec sync await confirmation.
