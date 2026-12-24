# Tasks

## 1. Design and storage

- [x] 1.1 Run `make proposal-shots` and record the maintainer's layout choice in docs/design-decisions.md.
- [x] 1.2 Add the owner-scoped entity, migration and generated schema. Run `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema` and test isolation, replay, export and deletion.
- [x] 1.3 Add local storage and offline ops. Verify reconnect, deletion and exclusion from Today, search, counts and notifications in web tests.

## 2. Creation and access

- [x] 2.1 Test Go and web copies against shared fixtures covering nested steps, activity, dates, DST, replay and stale destinations.
- [x] 2.2 Implement authenticated REST, CLI and MCP operations. Test missing credentials, ownership, invalid bodies and successful round trips with `make web` and `go test ./...`.
- [x] 2.3 Implement the menu, Templates screen and Quick Add picker. Verify keyboard use, cancellation and repeated offline creation with `npm test` and `npm run build` in web.

## 3. Verification

- [x] 3.1 Update help, API reference and changelog. Run `make docs` and `make docs-check`.
- [x] 3.2 Inspect before and after with `make preview` and `make shots` at 390 and 1280 in light and dark. Run `make bundle-budget` and `make check`.
- [x] 3.3 Archive and verify with `make docs`, `make docs-check` and `openspec validate --all --strict`.
