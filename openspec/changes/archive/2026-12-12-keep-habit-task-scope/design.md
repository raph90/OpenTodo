## Context

The panel updates the projected date before it opens the task page. Opening the same series again currently discards the explicit task route.

## Goals / Non-Goals

Preserve the chosen view on the same task. Keep normal navigation to another task.

## Decisions

Read the current route at task-page navigation time and retain its task mode only for the same ID. Both desktop and phone use this route.

## Risks / Trade-offs

Leaking the flag across task IDs would bypass the habit page. A regression test covers the transition to another ID.
