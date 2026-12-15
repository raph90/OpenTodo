# Proposal

## Why

In Day and Week the sticky section above the hour grid (multi-day bars, all-day chips and the unscheduled lane) can take a third of the screen. On a desktop Week with a busy day it pushes 10:00 down by about 250 px; on a phone the lane already folds, but the all-day chips and bars above it never do. The owner wants to fold the whole section away to see more of the day, on the phone and on the desktop.

## What Changes

- The "all day" label at the start of the section becomes a toggle, in Day and Week, at every width and pointer. Folded, the section is one thin row: each day shows how many items it holds (all-day events, deadlines, bars and unscheduled tasks), and nothing else.
- The folded row stays the unscheduled lane's drop target, so a block can still be dragged off the grid onto a day.
- The choice is kept on this device only, never synced, and survives reloads, offline too. It starts open, so nothing changes until someone folds it.
- While the keyboard selection is an item of the folded section, the section shows, as a folded lane does today.
- The phone's existing per-lane fold ("Unscheduled 7") stays as it is inside an open section.

Nothing is **BREAKING**: no op, no field, no route, no environment variable.

Out of scope:
- Month, Quarter, Plan and the phone's Week agenda, which have no all-day section.
- Folding single days or single kinds of item (only events, only bars).
- Syncing the choice across devices.
- A keyboard shortcut: the toggle is a focusable button with `aria-expanded`, reachable with Tab.

Roadmap: polishes the calendar of the **Calendar and time blocking** area; a fork change listed in `fork/CHANGES.md`.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `time-blocking`: a new requirement, "Folding the all-day section", for the Day and Week grids.

## Impact

- **Web:** `web/src/app/CalendarView.tsx` (the gutter label and the sticky header), `web/src/app/calendar/DayColumn.tsx` (the folded row per day), a device-stored value next to `laneFold.ts`.
- **Docs:** the calendar guide gains a sentence; `fork/CHANGES.md` row; changelog fragment.
- No server, op schema or dependency change.
