# Proposal

## Why

With day parts on and Today ordered by Due date, a task with neither a part nor a time sorts first, and a task in a calendar slot, having no time of its own, counts as one of them. So a 12:30 slot's tasks and an undated-time task stood above a 09:30 task. People expect a day ordered by time, with the tasks that have no time at the bottom.

## What Changes

- In the Due date order with day parts on, a task with no part, time or slot comes **after** This Evening, not first.
- A task in a slot without a part of its own takes the part its slot's start falls in (a 12:30 slot's tasks sort in Afternoon at 12:30).
- Manual order and Time of day grouping are unchanged.

ROADMAP: no row. No op change, no new environment variable.
