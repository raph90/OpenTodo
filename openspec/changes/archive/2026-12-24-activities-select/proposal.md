## Why

Grouped by section (or label, or stat), the Activities tab still lists every logged activity a second time under "Today" and "Yesterday" below the groups, so the list reads as if it were grouped by day. The owner also has no way to act on several activities at once: putting ten activities in a new section, labelling them, or logging a routine of several means opening each one.

## What Changes

- The Today and Yesterday blocks under the list are removed. Today's total stays in the table's Today column, and it now opens the total correction. Yesterday and older days are corrected on the activity's page, whose history by day is already editable.
- One-offs, which have no row in the table, are listed under "One-offs" (with Today or Yesterday beside each) only while one was logged today or yesterday, each correctable in place.
- The Activities table gets a selection, on the model of the All projects table: Ctrl or ⌘+click, Space or x tick a row, Shift extends, Ctrl+A selects all, Escape clears; "Select activities" and "Select all" in the page's menu show the boxes on touch.
- The selection bar's Actions: Log (each ticked activity's usual serving, today), Move to section (while the tab has sections) and Labels (adds the label to all, or removes it from all when all have it). Each writes one batch with one Undo.

## Capabilities

### New Capabilities

### Modified Capabilities
- `activities`: the Activities tab loses the day totals under the list, gains the One-offs list and the table's selection.

## Impact

- Web only: `web/src/app/habits/activities/ActivitiesTab.tsx`, a new `activityBulk.tsx`, `HabitsScreen.tsx`; `web/src/lib/activityActions.ts` (`logActivities`), `web/src/lib/trackerSections.ts` (`setTrackerSections`). No op schema, REST, MCP or server change: every write is an existing op on `task` (`tracker_section_id`, `labels`) or `habit_tally`.
