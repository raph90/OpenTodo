## Why

The timeline only shows Days or Weeks, so a project that runs for months or a year of projects does not fit on screen. The scale is hidden in the display menu, and while dragging a bar there is no way to see which date it will land on.

## What Changes

- Three more scales, Months, Quarters and Year, on the project timeline and the All projects timeline, with wider ranges and coarser Earlier and Later steps.
- The scale is a segmented control directly above the timeline. The display menu no longer offers it.
- While dragging, a dotted vertical line and a date label show where the date will land.
- Drops snap to the scale: to the day in Days and Weeks, to the nearest week start in Months and Quarters, and to the 1st or 15th in Year.
- Bars are at least 12 px wide.

## Capabilities

### New Capabilities

### Modified Capabilities
- `project-timeline`: the layout's scales and control, snapping and the drag guide, the keyboard requirement, narrow screens and the range steps.

## Impact

Web only: `web/src/lib/timeline.ts`, `web/src/app/TimelineView.tsx`, `timelineZoom.ts` and `task-list/ListChrome.tsx`. The scale stays a device choice under `ot.timeline.zoom`. No data or op change. The control adds one row above the grid, past the two-row chrome budget, by the owner's choice; the budget test names this exception.
