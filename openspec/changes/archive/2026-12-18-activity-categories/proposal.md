# Proposal

## Why

One run can belong to both Fitness and Outdoors. Stat effects alone cannot express this, and Measures has no grouping. This addresses fork task `4df86ef1-18eb-410b-a4e2-b151e73de4a7`, not an item in `ROADMAP.md`.

## What Changes

- Pick multiple labels on activities and measures from the same suggestions.
- Group by category or show one list. Activities also keep grouping by stat.
- Choose the current order, A–Z or Z–A independently on each tab.

Manual ordering, icons, colours, timers, links, maps and new API surfaces are out of scope.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activities`: label activities and organise the list without changing logs.
- `measures`: label and organise measures separately from habit numbers.

## Impact

Use the existing web forms, header menus and list sections. Reuse task label IDs and add label IDs to measure ops. No new dependencies, environment variables or breaking changes.
