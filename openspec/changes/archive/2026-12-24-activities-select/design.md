## Context

The Activities tab (`ActivitiesTab.tsx`) renders the groups, then always two `DayTotals` blocks listing each activity logged today or yesterday. The table already has a Today column. The All projects table and the Notes page share a selection pattern (`useSelection`, `SelectionBar`, `ActionMenu`).

## Goals / Non-Goals

**Goals:** a grouped list shows only its groups; several activities can be logged, moved to a section and labelled at once.

**Non-Goals:** bulk delete or bulk edit of servings; a selection on the Measures tab; logging an amount other than each one's usual serving.

## Decisions

- **D1 Today's total in its cell.** The Today cell becomes a button that opens the existing total editor (`LogDialog` kind `total`) for today. Correcting yesterday moves to the activity's page, which already edits any day. Alternative kept out: a Yesterday column, which costs width on a phone for a rare correction.
- **D2 One-offs only while there are some.** One-offs have no row (they are not listed activities), so the only place their recent totals show is a "One-offs" group after the list, shown only while one was logged today or yesterday.
- **D3 Selection as on All projects.** `useActivityBulk` mirrors `useProjectBulk`: the same keys, Select mode on touch, a tick in place of the row's icon, the row tinted. The order a Shift range follows is the list's order as shown, each activity once (an activity under two labels or stats is listed twice).
- **D4 One batch, one Undo.** `logActivities` plans each activity's log (with its linked habits) inside the tally lock and applies all changes as one undoable batch. `setTrackerSections` writes every `tracker_section_id` in one batch. Labels reuse `applyBulk` with the `label` action, the same as task lists.

## Risks / Trade-offs

- Removing Yesterday from the tab: a log made yesterday is corrected from the activity's page, one tap further. Accepted: the owner reported the day blocks as noise.
