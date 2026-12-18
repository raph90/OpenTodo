# Tasks

## 1. Label assignments

- [x] 1.1 Write failing tests for creating and editing both types with labels. Add measure label IDs to the schema, regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, and check sync and encryption tests.
- [x] 1.2 Add a shared label field and save IDs through existing actions. Verify both forms can choose, create and remove labels without losing other edits in focused Vitest tests.

## 2. List organisation

- [x] 2.1 Test and implement pure sorting and grouping helpers. Cover repeated IDs, deleted labels, uncategorised items and all three orders.
- [x] 2.2 Test and add both menu controls and group rendering. Verify stat preferences, independent sort choices, single daily totals and the separate habit section in Vitest.
- [x] 2.3 Update both guides, fork changes and changelog. Extract English messages and run `make docs`, `make docs-check`, `make i18n-check` and `make ui-lint`.

## 3. Integration

- [x] 3.1 Check changed files with ESLint, validate the change with OpenSpec and check `make bundle-budget`. Record results for the fork and leave full `npm test`, `npm run build`, `go test ./...` and `make check` to CI where needed.
