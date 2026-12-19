# Tasks

## 1. Web

- [x] 1.1 Reproduce the missing serving in `activityLinks.test.ts` and check that undoing completion and undoing the split leave the original link intact.
- [x] 1.2 Include the private link in the split batch. Verify the focused Vitest cases pass and run ESLint on touched files.
- [x] 1.3 Document the change in `fork/CHANGES.md` and `changelog.d/Fixed/`. Run `make docs` and `make docs-check`.

## 2. Go

- [x] 2.1 Add failing REST and assistant tests for split writes. Check one serving on completion and no copy for a removed link.
- [x] 2.2 Share the private effect plan between both paths. Verify with `go test ./internal/httpapi ./internal/agenttools -run 'Split|Activity'`.

## 3. Integration

- [x] 3.1 Check the change with `openspec validate split-activity --strict`. Leave `npm test` and `npm run build` in `web/`, `go test ./...` and `make check` to CI where local checks are limited to focused tests.
