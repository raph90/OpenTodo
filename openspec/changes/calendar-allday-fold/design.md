# Design

## Context

- The sticky header of the Day and Week grid (`CalendarGrid` in `web/src/app/CalendarView.tsx`) holds, per day, the name and capacity, the span band of multi-day bars, the all-day strip (events and deadlines, capped at three with "+N") and the unscheduled lane (`DayHeader` in `web/src/app/calendar/DayColumn.tsx`). The gutter on its left prints "all day".
- On a touch screen or a narrow window, the lane already folds behind "Unscheduled (n)" (`laneFold.ts`, a `createStoredValue` kept per device), and the strips and lanes scroll inside a region capped at 3.5 rows or 25 dvh (`LANE_REGION_MAX`). The desktop has neither.
- "+N" per day is also a device value (`allDayExpanded.ts`).

## Goals / Non-Goals

**Goals:** one control that frees the space of the whole section, on every width, kept per device, with drops and keyboard selection still working.

**Non-Goals:** per-day or per-kind folding, a shortcut, syncing, the views without an all-day section.

## Decisions

### D1. The gutter label is the toggle
The "all day" label becomes a ghost button with a chevron, in the gutter where it already is: no new chrome row, nothing added to the header's right side (the interface budget stays the same). `aria-expanded` states the section; its accessible name is "All day".
**Alternative:** an item in the view's ⋯ menu. **Why not:** two taps away, and the place a person looks is the section itself.

### D2. Folded: one row of counts per day
Folded, `DayHeader` renders its name and capacity, then one row (`min-h-8`, the lane's own height) holding a count chip of the day's items: all-day events + deadlines + bars on that day + unscheduled tasks. A day with none shows an empty row. The span band is not drawn. The chip uses the lane header's chip style (`data-lane-count` look), so it reads as the same kind of number.
**Alternative:** keep the bars and hide only the chips and lanes. **Why not:** bars alone still take rows on a busy week, and the request is to see more grid.

### D3. The folded row is the lane's drop target
The row carries `data-drop-lane={date}` and the lane's add gestures, so `calendarDrag` resolves it exactly as today; no drag code changes. A drop selects the task, as any drop does, so D5 shows the section with it until the selection moves on; the kept choice stays folded. The usual Undo toast follows.

### D4. A device value, open by default
`calendar.allDayFold` through `createStoredValue` (as `laneFold.ts`): `'closed'` or absent. One value for Day and Week. It sits next to the lane fold, which keeps its own value and rules inside a shown section.

### D5. The selection shows the section
When the selected id is an item of the section (a lane task, a span, a deadline), the grid draws the section as shown, without writing the device value, as a folded lane does for its selected task today.

## Risks / Trade-offs

- **Two folds on a phone** (the section and, inside it, the lane). The lane fold only applies when the section is shown, and both use the same chevron, so they read as nested. If it confuses, the later step is to drop the lane fold, not to add a third control.
- **A folded section hides deadlines.** The count includes them, and the deadline still shows on the day in Month and in lists. Acceptable for a choice the person makes.
