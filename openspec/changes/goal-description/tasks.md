# Tasks

## 1. Fields and server

- [x] 1.1 Add `goal.description` (`kString`, content) and `goal.notes_doc` (`kDoc`, content) to `Schema` in `internal/sync/ops.go`; regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; verify `go test ./internal/sync` passes
- [x] 1.2 Add `goal.notes_doc` to `internal/sync/docfields.go`, `CompactFields` (with its description), `internal/activity.Opaque`, `web/src/lib/activity.ts` `OPAQUE` and `internal/agenttools/relay.go` `unmarkable`; add both fields to `internal/e2ee.ContentFields["goal"]` (goals are not in the activity feed, so no fixture case); verify `go test ./internal/activity ./internal/e2ee ./internal/agenttools ./internal/sync`
- [x] 1.3 Apply `MaxNotesBytes` to the goal pair in `internal/demo/sandbox.go` `CheckOp`, with a test that a 32 KB goal description is accepted and a larger one refused; verify `go test ./internal/demo`
- [x] 1.4 Goals HTTP API test: `PATCH /api/v1/goals/{id}` with `description` writes one op and `GET` returns it; verify `go test ./internal/httpapi -run Goal`

## 2. Client data

- [x] 2.1 Add `description` and `notes_doc` to `Goal` in `web/src/lib/types.ts`, empty defaults in `web/src/lib/ops.ts`, `'goal.notes_doc': 'description'` in `DOC_FIELDS`, `'goal'` in `NoteTarget.entity`; extend the parameterised note tests in `web/src/lib/notes.test.ts` to goals (pairing in one batch, merge of two offline edits, fold of a plain-text write); verify `npm test -- notes` in web/
- [x] 2.2 Goal fold preference: generic `useNoteFolded` / `setNoteFolded(entity, id)` in `web/src/lib/localData.ts` (meta key `goal-note-folded:<id>`, the project wrappers kept); verified by the fold test in `web/src/app/goals/goalNote.test.tsx`

## 3. Goal page

- [x] 3.1 Extract `ProjectNote`'s rendered / editing / fold / outline block into `web/src/app/EntityNote.tsx`; `ProjectNote` wraps it; verify the existing project-note tests pass unchanged (`npm test -- ProjectNote`)
- [x] 3.2 `GoalNote` at the top of `GoalPage` (after `PageHeader`, before Period), **Add description** in the header actions while empty, `goal.note` Shift+P in `web/src/lib/shortcuts.ts` (`views: ['goals']`); test: add, edit with Shift+P, Esc saves, empty draws nothing, long folds; verify `npm test -- goals` and `npm run build` in web/
- [ ] 3.3 Strings through `t()` and `make i18n-check`; `make shots` of a goal page with and without a description at 1280 and 390 px, light and dark, reviewed with the `ui` skill

## 4. Docs and release

- [x] 4.1 `docs/goals.md` "Describe a goal" section; `docs/sync.md` "Mergeable documents" names goals (goals are not yet in the sync or e2ee entity tables); run `make docs` and `make docs-check`
- [x] 4.2 Changelog fragment `changelog.d/Added/goal-description.md`
- [ ] 4.3 `make check` passes
