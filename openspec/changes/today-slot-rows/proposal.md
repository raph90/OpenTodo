## Why

When the day is planned with calendar slots, Today loses the slot. A 16:00–16:45 "Admin" slot holding five tasks shows up as five unrelated rows, each with "16:00" and the stack icon in its time column. The slot's name is only in a tooltip, and its length and progress ("2 of 5 done") aren't shown anywhere in Today or Upcoming. The calendar shows "Admin, 45 minutes, 2 of 5"; the lists show five tasks that happen to share a start time. See [#2677](https://github.com/OpenTodoApp/OpenTodo/issues/2677).

## What changes

While Today or Upcoming follows the clock (grouped by day or time of day, ordered by Due date ascending), a slot of that day is one row at its start: its stack icon, name, time range and progress (**Admin · 16:00–16:45 · 2 of 5**). The tasks it shows are listed under it, indented one step, in the slot's order. The row folds its tasks away and opens the slot's popover. A task dragged onto the slot row joins the slot, a task dragged within the slot's rows changes its place in the slot, and a task dragged out of them leaves the slot.

The tasks stay task rows: selection, bulk actions, counts and the Today limit (one place per task) are unchanged. Nothing new is stored: the slot row is drawn from the slots and tasks the device already holds, and the drags write the slot's existing `task_ids` and the task's date, as the calendar's do.

## Scope

- In: Today and Upcoming while they follow the clock; the slot row on desktop and in the phone screens; folding; the three drags; Up next unchanged.
- Out: other layouts (manual order, other groupings and orders keep one row per task, ordered by the slot's start as `slot-list-order` does), project and label lists, the calendar views (which already draw slots), habits in slots (a later change), and the server.

Builds on `slot-list-order` and the fork's Today as one day (day entries). No new setting, op field, route or dependency.
