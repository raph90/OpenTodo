# Proposal

## Why

A goal is a title, dates and a way to measure progress (`internal/sync/ops.go` `Schema["goal"]`). There is nowhere to write why the goal matters, what "done" looks like, or the plan behind it, so that context lives in a separate note or nowhere. Projects, tasks and notes already carry a collaborative Markdown note (`description` + `notes_doc`, `project-notes`), and the client machinery is keyed by `DOC_FIELDS` (`web/src/lib/docfields.ts`), so a goal can have the same note for the cost of a few map entries and one component.

## What Changes

- **Two additive goal fields:** `description` (the Markdown projection) and `notes_doc` (the mergeable document), the same pair as tasks, projects and notes. Both default to empty, are written through the op log, work offline and converge under the rich-text rules: concurrent edits merge, and the projection is written in the same batch.
- **A description at the top of every goal page.** It sits under the page header, above the Period switch and the progress cards. It is rendered as Markdown; clicking it, or pressing <kbd>Shift</kbd>+<kbd>P</kbd>, opens it in place in the same editor as project notes, and <kbd>Esc</kbd> saves and closes. An empty description draws nothing; the goal page's actions offer **Add description**. Long descriptions fold after about eight lines, remembered per device.
- **Content for encrypted accounts:** both fields are content, so an encrypted account's goal description never leaves the device in plaintext.
- **Readers keep working:** the Goals HTTP API and the JSON export carry both fields; history, activity and the demo sandbox treat `goal.notes_doc` as opaque and cap it like other notes.

Out of scope:
- Goal metrics, habit measures and the removal of Daily rating (the follow-up changes `habit-measure` and `goal-average-metric`).
- MCP, assistant and CLI access to goals (none exists yet; `goals` leaves them to a follow-up).
- Showing the description anywhere but the goal page (Goals list, sidebar, Today tracker).

ROADMAP: no row; extends the Goals space delivered by `goals`.

Nothing here is **BREAKING**: two additive fields on an existing entity, no new route, no new environment variable, no dependency.

## Capabilities

### New Capabilities
- `goal-description`: the Markdown description on a goal: its fields, where and how it is shown and edited, offline and convergence behaviour, encryption, and how it reaches the API, export and history.

### Modified Capabilities
None. The `goals` capability is still an open change (`openspec/changes/goals`), so this change adds its own capability rather than a delta against a spec that is not yet archived.

## Impact

- **Op schema:** `goal.description` (`kString`, content) and `goal.notes_doc` (`kDoc`, content) in `internal/sync/ops.go` `Schema`, regenerated with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; `internal/sync/docfields.go`, `internal/activity.Opaque`, `internal/agenttools/relay.go` `unmarkable` and `web/src/lib/docfields.ts` `DOC_FIELDS` gain `goal.notes_doc`; `internal/e2ee.ContentFields["goal"]` gains both fields.
- **Server:** `internal/demo/sandbox.go` `CheckOp` applies `MaxNotesBytes` to the goal pair.
- **Web:** `web/src/lib/types.ts` `Goal`, goal defaults in `web/src/lib/ops.ts`, `NoteTarget.entity` in `web/src/app/NotesEditor.tsx`, a `GoalNote` component (extracted with `ProjectNote` into one shared note block) at the top of `web/src/app/goals/GoalPage.tsx`, the `goal.note` shortcut in `web/src/lib/shortcuts.ts`, the fold preference in `web/src/lib/localData.ts`.
- **Docs:** `docs/goals.md` (a "Describe a goal" section), `docs/sync.md` "Mergeable documents", `docs/e2ee.md`.
- **Size:** no dependency. The editor chunk is already lazy; the goal page loads it only when the description is opened. Under 1 KB gzipped added to the entry bundle.
