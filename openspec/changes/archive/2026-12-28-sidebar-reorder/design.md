## Context

The sidebar draws Primary (a collapsible group of destinations in the synced `sidebar_order`), then "Habits and stats" (Habits, Activities, and `GoalsSidebar`'s Stats, Goals and Measures), then More, Favourites, Projects, Labels and Views. Projects and labels drag already (`lib/dnd` `beginDrag`, `data-drop-target`). Favourites move only from their menus, views only by swapping positions, primary destinations only in Settings → Appearance, and the groups not at all.

## Goals / Non-Goals

**Goals:** one list of destinations; every group and row of the sidebar reorderable by dragging with a mouse and on touch; orders synced and correct offline.

**Non-Goals:** dragging a row into another group; reordering the More group's entries; changing what a row opens.

## Decisions

### D1. Five more primary destinations

Their ids are `habits`, `activities`, `goal-stats`, `goals` and `measures`. `goal-stats` avoids the More entry `stats` (Statistics). A destination shows only while its space is on (`useSpaces`).

The default order puts them right after Projects. `orderDestinations` places an id missing from the stored order right after the id that precedes it in the default order, instead of at the end. A person who reordered before this change therefore finds them after Projects, not at the bottom. For ids already in the stored order, nothing changes.

`MAX_PRIMARY_DESTINATIONS` becomes 13. The "Habits and stats" group, its fold state (`habits`) and `GoalsSidebar` are removed. The Goals entries keep `selectGoalsTab`, so the tab is remembered.

### D2. One drag hook for the sidebar's lists

`useSidebarSort(kind, onMove)` wraps `beginDrag`, as `useLabelDrag` does:
- A row carries `data-drop-target="<kind>:<id>"`.
- The hook reports `{ id, zone: 'before' | 'after' }` from the pointer's half of the row.
- The row draws the accent line `dragFeedback` uses.
- Dropping calls `onMove(id, placement)`.

Touch gets the hold-then-move of `beginDrag`. A hold released without moving still opens the row's menu (`onHoldRelease`, as today).

Each kind writes its own order:
- **Primary destinations:** `moveDestinationTo(row, id, placement)` writes the whole `sidebar_order`, keeping unknown ids, as `moveDestination` does.
- **Favourites:** `moveFavouriteTo(kind, id, placement)` rewrites the shown slots, as `moveFavourite` does.
- **Views:** `moveViewTo(id, placement)` writes positions through `planMove`, as labels do.

On the phone drawer, the rows of the destinations the tab bar holds are left out, and a placement counts only among the rows shown. The stored order is the full list with the moved id put next to its target.

### D3. Group order

`user_prefs.sidebar_groups` is a comma list of `primary`, `more`, `favourites`, `projects`, `labels` and `views`. It is read with `orderDestinations`' rules: missing ids follow in the default order, and unknown ids are kept.

A group header is its own drag source, with the same hook (kind `group`). A drop writes the whole list. Alt+↑ and Alt+↓ on a focused header move the group one place and announce its new place.

Where More is a menu (from 768 px with a fine pointer), it stays the row after Primary's destinations and is not in the group order there.

## Risks / Trade-offs

- [Thirteen primary rows push Projects down] → Primary stays collapsible, and the space's switch in Settings → Features takes a space's rows away.
- [A group header drag could steal a tap on its fold toggle] → the drag only lifts after the pointer moves (mouse) or after the hold (touch), as on rows; a tap still folds.
