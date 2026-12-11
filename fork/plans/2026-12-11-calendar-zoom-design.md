# Calendar zoom: Ctrl/⌘ + wheel and pinch change the hour height

Fork change, 2026-12-11. OpenTodo task 6a3211f6 ("Holding Ctrl/CMD and rolling the mouse wheel on the calendar view should expand/contract the size of the timeslots… pinch on mobile should have the same effect"). Upstream issue OpenTodoApp/OpenTodo#2678 (open, undecided).

## Goal

In the Day and Week views, the owner can make the time grid taller (more room per hour, easier to read and drop into short slots) or shorter (more of the day on screen), with the gestures their hands already use: Ctrl/⌘ + mouse wheel on a desktop, a two-finger pinch on a touch screen. Each gesture also has a way to do it without the gesture.

**Success:** a Ctrl/⌘ + wheel or a pinch over the grid changes the hour height smoothly. The time under the pointer, or under the pinch's centre, stays where it is. Clicking, dragging, resizing and dropping still land on the right time at any zoom. Leaving the Calendar page and coming back shows the default height again.

## Decisions

| # | Decision | Why |
| --- | --- | --- |
| Z1 | The scale is **px per minute**, from **0.4** to **2.4**. The default is upstream's `PX_PER_MIN` (**0.8**, so 48 px an hour); the range is 24–144 px an hour. | 0.4 still fits a whole day on a laptop; 2.4 makes a 15-minute slot 36 px tall, enough to drop into and read. |
| Z2 | **Not remembered.** The scale is component state of the calendar page. It survives switching Day ↔ Week and moving through dates on the same visit, and resets to the default when the page unmounts or reloads. | Owner's choice (2026-12-11). |
| Z3 | Applies to the **Day and Week** time grids only. Month, Plan, the agenda list and the all-day band are unchanged. | Only those views have an hour axis. |
| Z4 | **Ctrl/⌘ + wheel** over the grid's scroller zooms it and calls `preventDefault` there, so the browser does not zoom the page. Elsewhere, and without the modifier, the wheel behaves as today. Each wheel step multiplies the scale by `1.1^(−deltaY/100)`, which also handles trackpad pinch on macOS: it arrives as wheel events with `ctrlKey`. | One rule covers mouse wheels and trackpads. |
| Z5 | A **two-finger pinch** over the grid zooms it, whatever the "Allow pinch zoom" setting says: the grid sets `touch-action: pan-x pan-y` and handles the two pointers itself. Off the grid the page behaves as today. Scale = start scale × (current finger distance ÷ start distance), clamped. | Owner's choice: a pinch over the grid zooms the grid. |
| Z6 | **Anchor:** after each change the scroller's `scrollTop` is set so that the minute under the pointer or pinch centre is at the same screen position: `newTop = minuteAt × newScale − offsetInViewport`. | The grid must not jump away from what the owner is looking at. |
| Z7 | **Alternative to the gestures** (WCAG 2.5.1, accessibility-aa D3): three items in the calendar's "…" options menu, beside "Show completed tasks": **Larger time slots** (× 1.25), **Smaller time slots** (÷ 1.25), and **Default size**, which shows only when the scale is not the default. At a limit, the item for that direction is disabled. | The owner asked for "a slider in display options". The calendar's options are a menu (`role="menu"`), and a slider inside a menu breaks its keyboard and screen-reader pattern. Menu items keep the menu accessible and do the same job. **Owner to confirm.** |
| Z8 | A gesture in progress cancels nothing else, but a pinch's second finger ends any drag that the first finger started (the existing drag code already gives way to a second pointer, as `edgeSwipe.ts` does). | A pinch must never drop a task by accident. |

## Architecture

- **`web/src/lib/gridScale.ts` (new, pure):** `MIN_SCALE`, `MAX_SCALE`, `DEFAULT_SCALE = PX_PER_MIN`, `clampScale`, `wheelScale(scale, deltaY)`, `pinchScale(startScale, startDist, dist)`, `anchoredScrollTop({ minuteAt, offset, scale })`, `stepScale(scale, 'in' | 'out')`. These are unit-tested.
- **`web/src/app/calendar/gridScale.tsx` (new):** `GridScaleProvider` (state, `useState(DEFAULT_SCALE)`) and `useGridScale(): { scale, setScale, zoomAt(next, anchor) }`. `CalendarView` wraps its Day/Week body in the provider. Being component state is what makes Z2 hold.
- **`PX_PER_MIN` stays exported** from `calendar/grid.ts` as the default. `GRID_HEIGHT` becomes `gridHeight(scale)`, with the constant kept for any caller outside the grid. Each of the 27 uses in `CalendarView.tsx`, `DayColumn.tsx`, `FrameBand.tsx` and `SlotBlock.tsx` reads `scale` from the hook. `useCalendarDrag({ pxPerMinute })` already takes the value as a parameter and gets the live scale. The grid's background lines use `scale` in their inline `backgroundSize`.
- **`web/src/app/calendar/useGridZoom.ts` (new):** attaches the wheel listener (non-passive, so it can `preventDefault`) and the pointer-based pinch to the scroller ref. It computes the anchor and calls `zoomAt`.
- **Menu items** go in `CalendarView`'s `overflow`, as a small `CalendarScaleItems` component.
- No sync, no ops, no server, no settings. Strings are English only: "Larger time slots", "Smaller time slots", "Default size".

## Testing

- **Unit (`gridScale.test.ts`):** clamping at both ends; wheel step direction and size; pinch ratio; that the anchor keeps the minute under the pointer at the same offset; step in/out and the disabled limits.
- **Component (`calendarZoom.test.tsx`):**
  - Ctrl+wheel over the Week grid changes an hour label's `top` and the grid height. A plain wheel does not.
  - Ctrl+wheel outside the grid is not prevented.
  - A synthetic two-pointer pinch changes the scale.
  - The menu items change the scale and "Default size" resets it.
  - Unmounting and remounting `CalendarView` resets to 0.8 (Z2).
  - At scale 1.6, clicking the grid at y px creates at the right slot, and a drag drop lands on the right time (`slotFromOffset` with the live scale).
- **Accessibility:** `scripts/ux-audit/drag-alternatives.json` (or the gesture list it shares) names the pinch with the three menu items as its alternative, and `dragAlternatives.test.ts` passes.
- **Full CI checks run locally before the pull request** (fork/AGENTS.md, "Before a pull request").

## Out of scope

Zoom in Month or Plan, remembering the zoom, keyboard shortcuts (Ctrl/⌘ + = / − belong to the browser's page zoom), and animation of the zoom change.

## Upstream

A `fork/CHANGES.md` row (fork-only, offered on #2678). If upstream builds it, take theirs.
