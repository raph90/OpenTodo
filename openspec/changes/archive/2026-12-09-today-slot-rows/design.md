## Context

Today and Upcoming group tasks into day groups (`listGroups`), and while Today follows the clock the fork places timed habits and calendar events among them as *day entries* (`placeDayEntries`, `lib/dayTimeline.ts`): each entry is anchored before a task row, so the task layout, selection, drags, manual order and counts never meet a row that is not a task (today-timeline D1). A slot already orders its tasks at its start (`slot-list-order`), and `SlotView` (`slotsOnDate`) gives each slot of a day its open and done tasks in the slot's order.

## Goals / Non-Goals

Goals: a slot reads as one block in Today and Upcoming, with its tasks under it; the slot can be folded, opened and filled from the list. Non-goals: changing what a slot is, the calendar, the server, or layouts that don't follow the clock.

## Decisions

### D1. Where and when
The slot row appears in Today and Upcoming while the list follows the clock: grouped by day (Upcoming) or time of day (Today), ordered by Due date ascending (`followsClock`). Any other layout keeps one row per task, ordered by the slot's start as `slot-list-order` already does. *Why:* with a manual order or another grouping a slot row has no obvious place, and the fork's other day entries follow the same rule.

### D2. The slot row is a day entry; its tasks stay task rows
A pure step, `placeSlotRows` (`lib/slotRows.ts`), runs after `listGroups` on each day group of the day it stands for:
1. For each live slot of that day (`slotsOnDate`), the group's top-level rows whose task the slot shows are taken out of their places and put back together, in the slot's order (`SlotView.open`, then any of `SlotView.done` the group still lists), where the first of them stood. Completed tasks that Today lists in its Done group stay there; the progress counts them either way. Their subtasks move with them.
2. Each moved row is marked `slot: <slot id>`; it keeps its depth, so the tree and its drags are unchanged.
3. The group gets a `slot` entry, anchored before the first moved row, or by its start time like an event when the group lists none of its tasks (an empty or all-filtered slot still shows, so a task can be dropped on it).

With day parts on, a slot's rows are gathered into the group of the slot's start, whatever part their own fields give them, and the row is anchored there. *Why:* one block in time is one place in the day; `slot-list-order` keeping a part per task was about sort order, not about splitting a slot across parts.

*Why rows, not a group of its own:* a slot sits inside a day part; a group per slot would split "Afternoon" into "Afternoon before the slot, the slot, Afternoon after", breaking headings, counts and group drags. *Why not subtasks of a stand-in parent:* every nesting path (drop depth, Make subtask, indent keys) would need a "this parent is a slot" exception.

### D3. Drawing
- **Slot row:** a fold chevron, the stack icon in the slot's colour, its name (`slotName`), its time range in the time column, and its progress ("2 of 5", done of shown tasks; "overfull" in the warning tone as the calendar block says it). It draws a task row's divider and grid so it lines up; on the phone screens it uses the phone row's anatomy, as habit rows do (fork: habit-phone-row). A click (or Enter) opens the slot's popover (`SlotDetails`).
- **Slot task rows:** indented one step by a row attribute (`data-in-slot`), not by depth; their time column is empty, since the slot row carries the time.

### D4. Folding
The slot row folds its tasks away. The state is per device, in the list's existing collapse set, under the key `slot:<id>`; a slot starts open. A folded slot hides its rows only: they stay in the list's model, so counts, selection and the Today limit are unchanged.

### D5. Drags (time layout)
Today and Upcoming in the time layout already take a drag between groups (a day part, a day). The slot adds three cases, resolved before those:
- **Onto the slot row:** the task joins the slot (`addTaskToSlot`: the slot's list with the task at its end, the task dated to the slot's day if it isn't, and taken out of the day's other slots).
- **Within the slot's rows** (a task of the slot): its place in `task_ids` changes, with the same drop line as manual order.
- **Out of the slot's rows** (a task of the slot dropped anywhere else in the list): it leaves the slot (`takeOutOfSlot`) and keeps its date and part, one Undo; moving it to another part or day is a second drag.
A task that is not the slot's, dropped between the slot's rows, joins the slot at that place. Each drag is one Undo, like the calendar's.

### D6. What stays the same
Selection, bulk actions, keyboard navigation and the Today limit see task rows only; the slot row is not selectable. Up next still names a task, habit or event. Search, filters and the row's own time column outside a slot are unchanged.

## Risks / Trade-offs
- A slot's task that a filter hides is left out of the slot's rows; the progress still counts the slot's shown tasks, as the calendar does.
- Two devices reordering a slot at once: `task_ids` is one field, last writer wins, as in the calendar.
- Upstream: this extends `calendar-slots` "Slots in capacity and lists" and is what #2677 asks for; the fork carries it until upstream decides.
