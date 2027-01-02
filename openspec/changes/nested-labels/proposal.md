# Proposal

## Why

Labels are flat (`internal/sync/ops.go` `Schema["label"]`), so someone who tags work by area ("Work", then "Meetings", "Reviews", "Hiring") ends up with a long list of unrelated-looking names. There is no way to see all "Work" tasks together without a saved view that lists every label by hand. Projects already nest (`project-hierarchy`), and the client has generic tree helpers (`web/src/lib/tree.ts`) that handle orphans and cycles without repair ops. The owner wants label pages to work like projects with sub-projects, and to add a kanban of sublabels later.

## What Changes

**Part (a): the hierarchy**
- **Sublabels.** A label gets an optional parent (`parent_id`, an additive op field), to any depth. A move that would put a label under itself or under one of its sublabels is refused. Concurrent moves that make a cycle converge the same way on every device, as for projects.
- **Sidebar.** Sublabels are indented under their parent, and a parent folds, as projects with sub-projects do. Dragging a label onto another label nests it. Dragging it above or below a row, or to the top level, moves it to that level. Order among siblings stays manual. Dropping a task on a label still adds that label to the task.
- **Label page.** It shows the label's own tasks, then one section per direct sublabel with that sublabel's tasks, nested recursively, in sidebar order. A task shows once on the page, in the first place that holds one of its labels. The display options still apply to the label's own tasks.
- **Filters.** `@Work` still matches exactly that label. The new `@@Work` also matches its sublabels at any depth, mirroring `#` and `##` for projects, on the device and on the server.
- **Tasks and deletion.** Applying a sublabel does not store its parent on the task. Deleting a label moves its sublabels up one level, in the same undoable batch. Labels have no archived or hidden state, so nothing else follows the parent.
- **Names.** Label names stay unique per workspace, ignoring case. There are no paths; chips and quick add `@name` are unchanged.
- **APIs.** REST `POST` and `PATCH /api/v1/labels` accept `parent_id`. The MCP tools `create_label` and `update_labels` accept `parent`, given as an id or a name.
- **Docs.** The labels guide describes sublabels and `@@`.

**Part (b): the board** (built in a later pull request, stacked on (a))
- A label that has sublabels offers a per-device List/Board switch. The columns are "No sublabel", then the direct sublabels. A task that carries a deeper sublabel counts in its ancestor's column.
- Dropping a card on a column swaps that sublabel and keeps the task's other labels. Dropping on "No sublabel" removes the sublabel and adds the parent if it is missing.
- A task in two sibling sublabels shows in the first, in sidebar order. Order within a column is the label's manual order.

No new mandatory environment variable and no breaking change to the op log: `parent_id` is an additive field that older clients ignore. They show the label flat.

Out of scope:
- Label paths (`Work/Meetings`) in names, chips or quick add.
- Storing implied parent labels on tasks.
- Nested labels for notes' label filters beyond what `@@` gives saved views.
- Sharing labels (labels stay personal).

ROADMAP: no row; extends `labels` and follows the `project-hierarchy` pattern.

## Capabilities

### Modified Capabilities
- `labels`: sublabels, the sidebar tree, the label page's sections, deletion with sublabels, the API and the board.
- `filter-queries`: the `@@name` term.
