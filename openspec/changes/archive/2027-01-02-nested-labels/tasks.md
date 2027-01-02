# Tasks

## 1. Model and sync

- [x] 1.1 Add `label.parent_id` (`kNullableString`, default null) to `Schema` in `internal/sync/ops.go`; regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; verify `go test ./internal/sync`
- [x] 1.2 Web tree helpers in `web/src/lib/labels.ts`: `labelTree`, `canNestLabel`, `moveLabelTo` with a parent, `nestLabel`; tests in `web/src/lib/labelTree.test.ts` for nesting, a refused cycle, a concurrent cycle resolved by clock and an orphan shown at the top level; verify `npm test -- labels` in web/
- [x] 1.3 Delete and merge re-parent sublabels in the same batch (`planDeleteLabel`, `planMergeLabels`); the delete confirmation names the sublabels that move up; tests for a parent, a middle label, a merge into a descendant and Undo; verify `npm test -- labels undoActions` in web/

## 2. Filters

- [x] 2.1 `@@name` in `internal/filter` (tokenizer, `Node.Descendants` on label terms, evaluation) and `web/src/lib/filter` (parse, print, evaluate, `labelTerms.ts`); new cases in `evaluate.vectors.json` and `testdata/formatted.txt`; verify `go test ./internal/filter` and `npm test -- filter` in web/
- [x] 2.2 `docs/filters.md` grammar names `@@`; verify `go test ./internal/filter` (docs error table) and `make docs-check`

## 3. Server and assistant tools

- [x] 3.1 REST: `validateParent` for labels (unknown, deleted, other workspace, self, descendant → 400), re-parent sublabels on a label's deletion through `PATCH`; tests in `internal/httpapi/label_parent_test.go` including 401 without credentials; record `v1_surface.json` with `-update`; verify `go test ./internal/httpapi`
- [x] 3.2 MCP `create_label` and `update_labels` accept `parent` (id or name, null for the top level) with the same refusals; tests in `internal/agenttools`; verify `go test ./internal/agenttools ./internal/httpapi -run Surface`

## 4. Sidebar and overview

- [x] 4.1 The Labels group and the labels overview render the label tree: indent, fold chevron (per-device `collapsedLabels`), drag onto a row to nest and beside a row to move to that level, own subtree refused, Alt+Up/Down among siblings; tests in `web/src/app/LabelsView.test.tsx` / `Sidebar` tests; verify `npm test -- LabelsView Sidebar` in web/
- [x] 4.2 The label menu offers **Move to…** (a label picker with **Top level**) as the keyboard way to nest; verify by a test that picks a parent and one that refuses a descendant

## 5. Label page

- [x] 5.1 `useSubLabelList` and `subLabelGroups`: the label's own tasks, then a section per sublabel in sidebar order, nested, each task once; tests in `web/src/lib/listGroups.sublabels.test.ts`; verify `npm test -- listGroups` in web/
- [x] 5.2 Render the sections (headed, indented by depth, folding, opening the sublabel's page), no reorder drop inside a section, no empty state while a section has tasks; phone list too; verify `npm test -- TaskListView PhoneList` and `npm run build` in web/
- [x] 5.3 `make shots` of the sidebar and the label page at 1280 and 390 px, light and dark, before and after, reviewed with the `ui` skill and a `ui-reviewer` pass

## 6. Docs and release (part a)

- [x] 6.1 The labels guide in `docs/` describes sublabels and `@@` (under 600 words); run `make docs` and `make docs-check`
- [x] 6.2 Strings through `t()`: `node ../scripts/i18n/extract.mjs --write` and `node scripts/i18n-check.mjs` in web/
- [x] 6.3 Changelog fragment `changelog.d/Added/nested-labels.md` and fork note `fork/changes/nested-labels.md` (`node scripts/fork-changes.mjs`)
- [x] 6.4 `make check` passes

## 7. Label board (part b)

- [x] 7.1 A per-device List/Board switch on a label page whose label has sublabels, absent otherwise; verify by a test that the switch shows only with sublabels
- [x] 7.2 Columns "No sublabel", then the direct sublabels in sidebar order; a deeper sublabel counts in its ancestor's column; a task in two sibling columns shows in the first; order by the label's manual order; tests of the column model in web/
- [x] 7.3 Dropping a card on a column swaps the sublabel and keeps the other labels, "No sublabel" removes it and adds the label when missing, one undoable task operation; keyboard move between columns; tests for each drop and Undo; verify `npm test` and `npm run build` in web/
- [x] 7.4 `make shots` of the board at 1280 and 390 px, light and dark, reviewed with the `ui` skill; the labels guide describes the board (still under 600 words); `make check` passes
