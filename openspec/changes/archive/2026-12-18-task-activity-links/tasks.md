# Tasks

## 1. Link and completion behavior

- [x] 1.1 Add failing Vitest and Go cases for plain and recurring tasks, bulk actions and duplicate offline completions. Test the chain with the toggle on and off. Verify Undo and reopening preserve independent logs.
- [x] 1.2 Implement private task links and linked entries in web and Go plans. Run the new tests and check caller isolation and replay.
- [x] 1.3 Add the editor control. Verify keyboard selection, removal and persisted choices in component tests. Run English extraction and make ui-lint.

## 2. Verification

- [x] 2.1 Update the guide, fork table and changelog. Run make docs and make docs-check.
- [x] 2.2 Run focused checks under UTC. Record results and any remaining CI checks (npm test and npm run build in web, go test ./... and make check).
