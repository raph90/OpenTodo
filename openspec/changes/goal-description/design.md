# Design

## Context

See proposal.md (Why). Current state:

- **Note machinery is entity-generic.** `web/src/lib/docfields.ts` `DOC_FIELDS` maps `task|project|note.notes_doc` to `description`; `NOTE_ENTITIES` derives from it and drives the pairing in `web/src/lib/ops.ts`. Server side, `internal/sync/docfields.go`, `internal/activity.Opaque` and `internal/agenttools/relay.go` `unmarkable` list the same three keys.
- **The project note is the template.** `web/src/app/ProjectNote.tsx` renders the projection with `Markdown`, swaps in the lazy `NotesEditor` (`note={{...project, entity: 'project'}}`) on click or Shift+P, folds after about eight lines with a per-device Dexie `meta` flag, and offers an outline for notes with headings. `NoteTarget.entity` is `'task' | 'project' | 'note'`.
- **Goal page layout.** `web/src/app/goals/GoalPage.tsx`: `PageHeader` (title, dates, Edit / Mark done / Delete), then the Period `SegmentedControl`, the three stat cards, the chart, breakdown, metric history, sub-goals.
- **Goals are personal.** Goal ops live in the author's personal scope; there are no goal roles, so anyone who can see a goal can edit it.
- **Encryption.** `internal/e2ee.ContentFields["goal"]` is `{"title", "metric_unit"}`; the web list comes from the schema's `Content` flags.

## Goals / Non-Goals

**Goals:**
- The same note as projects, with no second implementation of the rendered/edit/fold block.
- No new route, no Dexie version, no dependency.

**Non-Goals:**
- Roles or sharing for goals.
- Showing the description outside the goal page.

## Decisions

### D1. The same field pair: `description` + `notes_doc`

`goal.description` (`kString`, `Content: true`) and `goal.notes_doc` (`kDoc`, `Content: true`) join `Schema["goal"]`; `goal.notes_doc` joins `DocFields`, `activity.Opaque`, `unmarkable` and `DOC_FIELDS`; both join `ContentFields["goal"]`. Same names as every other note, so history labels, trash and webhooks that special-case `description`/`notes_doc` by name already work.

- **Alternative: a plain Markdown `description` string, last-writer-wins.** Rejected: two devices editing offline would lose one edit, and the merge machinery already exists.

**Data model impact:** two additive fields on `goal`; nothing renamed. Absent keys read as `''`. No Dexie version: neither field is indexed. Export and own-import carry them because they iterate the schema.

### D2. One note block for projects and goals

`ProjectNote`'s rendered / editing / folded block moves into a shared `EntityNote({target, editable, shortcutId, foldKey, emptyAction})` in `web/src/app/EntityNote.tsx`; `ProjectNote` becomes a thin wrapper that supplies the project's role check and the menu's "Add a note" request, and `GoalNote` supplies `editable: true`, the `goal.note` shortcut and the goal page's "Add description" action. `NoteTarget.entity` gains `'goal'`. The fold flag uses the existing `meta` key pattern, `goal.noteFolded.<id>`.

- **Alternative: copy `ProjectNote` to `GoalNote`.** Rejected: two copies of fold, outline and Markdown-source logic drift apart.

### D3. Placement and shortcut

`GoalNote` renders first inside `PageBody`, after `PageHeader`, before the Period control. An empty description renders nothing; `PageHeader`'s actions gain **Add description** (shown only while empty). Shift+P is registered as `goal.note` in the shortcut registry with `views: ['goals']`; `project.note` uses the same keys in the `project` view only, so there is no conflict.

### D4. Demo sandbox cap

`internal/demo/sandbox.go` `CheckOp` applies `MaxNotesBytes` to `goal.description` and `goal.notes_doc`, by turning the task/project condition into a set lookup.

### Interface budget

The description is content, not chrome: it adds no row above a list, no task property, no sidebar destination and no scroll region. An empty description costs nothing on screen; Add description joins the existing header actions. One new shortcut, registered without conflict.

## Risks / Trade-offs

- **[Older server refuses the new fields as `invalid_op`]** → As for every additive field: client and server ship in one binary; a device on an older server keeps its local text until the server is upgraded.
- **[Extracting `EntityNote` regresses project notes]** → The existing project-note tests run unchanged against the wrapper; a goal-note test covers the new caller.
- **[The description pushes the stats down on phones]** → Folds after about eight lines.

**Size:** no dependency; container image and runtime memory unchanged beyond the embedded bundle.

## Migration Plan

None: additive fields, absent means empty. Rollback is the previous binary; stored ops stay inert.
