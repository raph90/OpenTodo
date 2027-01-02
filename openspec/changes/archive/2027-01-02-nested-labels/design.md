# Design

## Context

See proposal.md (Why). Current state:

- **The label entity.** `Schema["label"]` in `internal/sync/ops.go` has name, colour, position, icon, workspace and the label page's display options and `manual_order`. The web `Label` type extends the generated `LabelFields`. `Task.labels` is a whole-list LWW register of ids.
- **Label writes.** `web/src/lib/labels.ts` holds create, update, `reorderLabel` and `moveLabelTo` (the shared `planStep` / `planMove` of `lib/ordering.ts` over `activeLabels`), and `planDeleteLabel` / `planMergeLabels`, which return one undoable batch.
- **Trees.** `web/src/lib/tree.ts` builds a forest from `parent_id` pointers: a parent outside the set makes its child a root, and a cycle is broken at the member whose `parent_id` clock is newest, with no repair op. Projects use it (`lib/projects.ts`, `app/SidebarProjects.tsx`), and their sidebar drag uses `app/listDrop.ts` (`zoneUnder`, `dropTarget`) and `lib/move.ts` `moveProjectTo`.
- **Sidebar labels** are flat `LabelRow`s with a handle drag (`useLabelDrag`, halves place before or after).
- **The label page** lists the open tasks carrying the label (`lib/listGroups.ts` `viewTasks` case `'label'`), grouped by project by default (`listGroupsInner`). A project page leads with its Sub-projects group (`subProjectGroups`, `app/SubProjects.tsx`, `app/task-list/useSubProjectList.ts`).
- **Filters.** `@name` is `KindLabel` in `internal/filter` and `{ kind: 'label' }` in `web/src/lib/filter/parse.ts`; `##name` sets `Descendants` on a project term. Both evaluators run the shared `web/src/lib/filter/evaluate.vectors.json`.
- **REST** validates task and project parents in `internal/httpapi/collections.go` (`validateParent`, `chainReaches`). MCP label tools live in `internal/agenttools/write_projects.go` (`create_label`) and `write_labels.go` (`update_labels`).

## Goals / Non-Goals

**Goals:**
- One additive field, no Dexie version, no new route, no dependency.
- The same tree rules and the same look as projects, so nothing new is learned.

**Non-Goals:**
- Paths in names, implied labels on tasks, an archived state for labels.
- Reordering tasks inside a sublabel section (the page's manual order is the label's own).

## Decisions

### D1. `label.parent_id`, a nullable string, derived into a tree

`parent_id` (`kNullableString`, default null) joins `Schema["label"]`, as on a project. The tree is never written to repair anything: `effectiveParents` / `buildTree` in `lib/tree.ts` give the same result on every device. A parent that is deleted, unknown or from another workspace makes its child a root. The web helpers in `lib/labels.ts`:

- `labelTree(labels)`: the forest of live labels (`buildTree` over `activeLabels`).
- A label's sublabels are read from that tree: `labelTree(labels).nodes.get(id).children` in sidebar order, `flattenTree` for every depth; `@@` walks the raw pointers with `descendants` from `lib/tree.ts`, as the server does.
- `canNestLabel(id, parentId, labels)`: false for itself or a descendant (`isDescendant`).
- `moveLabelTo(id, { parent_id, before | after })` and `nestLabel(id, parentId)`: the position among the new siblings (`planMove` over the siblings) and the parent, in one batch.

- **Alternative: store a path in the name ("Work/Meetings").** Rejected by the owner: renames would touch every child, and names are unique already.

### D2. The sidebar reuses the project tree's drag and fold

The Labels group renders the flattened `labelTree`, with `LabelRow` indented (`depth`) and a fold chevron like a project row. The fold state is a per-device meta key `collapsedLabels`. Unlike projects, a new device shows every label unfolded, since a label tree is small. The drag keeps its handle and uses `zoneUnder(..., true)` (top quarter before, middle inside, bottom quarter after) and `dropTarget` from `app/listDrop.ts`. The drop refuses the dragged label's own subtree. Alt+Up and Alt+Down step among siblings (`reorderLabel` over the siblings). The overview page shows the same tree. Dropping a task on a row stays `taskDrop.label`.

### D3. Sections on the label page follow the Sub-projects pattern, after the label's own tasks

`useSubLabelList(labelId, labels, allTasks, projects, keep, hidden)` (`app/task-list/useSubLabelList.ts`) gives every sublabel with the open tasks of its section, and the ids it took from the label's own tasks; the page's own list leaves those out. `hidden` leaves out habit records whose habit carries a label of the page, as the own list does. `listGroups` appends `subLabelGroups(p)` after the label's own groups: one `ListGroup` per sublabel, keyed `sub-label:<id>`, with `subLabel`, `depth` and a fold key `label:<id>:section:folded`, unfolded by default. A folded section hides its nested sections. Rows follow the page's display order, without the manual order, because that order belongs to the page's own tasks. A task shows once, in the section of its deepest label on the page, the first in sidebar order on a tie (owner decision); a task with only the page's label stays among its own tasks. A duplicate row would break the cursor, the selection and the drag keys. The sections render as the list's headed groups, indented by depth, with the sublabel's mark and an action that opens its page. Rows in a section take no reorder drop and no keyboard or menu move. Select counts the section rows, so a label whose tasks all sit in sections still offers it.

- **Alternative: a "Sublabels" group leading the page, like Sub-projects.** Rejected by the owner: the label's own tasks come first.
- **Alternative: a task under every label it carries.** Rejected: duplicate rows in one list break the cursor, the ticked set and drag ids, and the board has the same once-only rule.

### D4. Deletion and merge write the re-parenting in the same batch

`planDeleteLabel` adds a `parent_id` change for each live child, to the deleted label's parent. `planMergeLabels` moves the source's children under the target, or to the source's parent for a child whose subtree holds the target. Both are already one undoable batch. On the server, a REST `PATCH` that sets `deleted_at` on a label adds the same ops (the `extra` ops of `handlePatch`). A sublabel created under a label that another device deletes at the same time shows at the top level (D1's rule for a deleted parent), which is consistent on every device.

### D5. `@@name`, the same on both evaluators

The tokenizer reads `@@` as a label term with `descendants`, printed back as `@@`. It matches the ids named plus every descendant among live labels, following raw `parent_id` pointers without cycles (`descendants` in `tree.ts`; a `labelChildren` map in `internal/filter/evaluate.go` walked like `descend`). New shared vectors cover `@@`, a nested grandchild, a wildcard and a missing name. `formatted.txt` gains `@@` lines. In `labelTerms.ts` (the calendar's label checkboxes), an `@@` term is one of the other terms, not a checked label.

### D6. API and tools

`validateParent` gains `label`: the parent must exist, not be deleted, share the label's workspace, and not be the label or one of its descendants (`chainReaches`). `create_label` and `update_labels` take `parent` (id or name, null for the top level) and check the same rules against the snapshot. `v1_surface.json` records the new field and properties (`-update`).

### D7. The board: columns by direct sublabel, drops swap labels

The layout is a per-device meta value `view-mode:label:<id>` (`loadLabelLayout` / `saveLabelLayout` in `lib/sections.ts`, beside the project's `view-mode:<id>`), read as List unless it is `board` and the label has sublabels. `lib/labelBoard.ts` holds the pure model: `labelBoardShape` (the direct sublabels in sidebar order and each one's subtree), `placeOnLabelBoard` (the first direct sublabel whose subtree holds one of the task's labels, else "No sublabel" when it carries the label) and `labelsAfterColumnMove` (drop the labels of the old column's subtree, add the new column's sublabel, or the label itself for "No sublabel"). Columns are `ListColumn`s keyed `sublabel:<id>` (`sublabel:` for "No sublabel") with a `sublabel` field, so `BoardView` draws them like the desk's status columns: no quick add, no fold, no section menu. Their cards are the label's own tasks and its sublabels' tasks, in the label's manual order (`compareManual`).

Drops reuse the label page's own order (`useOwnOrder`, host `label`): a card dropped beside another card of its column reorders; beside a card of another column it goes through `across`, and a drop on the column itself through the board's `moveToSection`. Both write `dropInLabelColumn` (`lib/viewOrderMove.ts`, loaded with the first move): the task's `labels` and, with a place, the label's `manual_order`, in one undoable batch named "Moved to <column>". The board's Completed column and column folding are project features keyed by project; the label board leaves them out.

- **Alternative: remove only the one label that placed the card.** Rejected: a task carrying "Meetings" and "1:1s" would stay in the "Meetings" column after a drop elsewhere.

### Data model impact

One additive field, `label.parent_id`. Older clients ignore it and show labels flat. No image size or memory change, and no dependency.

### Interface budget

The sidebar keeps its destinations. A label row gains only the indent and the chevron a project row has. The label page adds no chrome above its first row; sections come after the label's own tasks, so the two-row chrome limit holds. No task property and no scroll region is added. Alt+Up and Alt+Down already exist on label rows, and no new shortcut is registered. The board's List/Board choice sits inside the label's display options, as a project's layout does, and its columns add no chrome row; Shift+Left and Shift+Right are the board's existing column moves.

### Proposal stories and patterns

No proposal story: the change reuses the project tree (Projects group) and the sub-projects-in-a-list pattern, which the owner approved in conversation. It uses "Where an item goes in the sidebar" and "Words on screen" from `docs/design-patterns.md`, and adds no new pattern.

## Risks / Trade-offs

- **A task that carries a label and its sublabel shows only among the label's own tasks** on that label's page → stated in the docs. The sublabel's own page still lists it.
- **Older clients flatten the tree** and could reorder labels as a flat list, writing positions that interleave siblings → positions are compared only among siblings, so the tree stays correct; only the order among siblings may change.
