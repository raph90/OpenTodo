# Design

## Context

The live `time-blocking` spec covers saved zoom and opening habit menus. The archived `grid-zoom` change describes zooming about the fingers, but the live spec does not say which midpoint to use. `calendarZoom.test.tsx` checks the resulting hour height, not the position of a minute across separate redraws.

## Goals / Non-Goals

**Goals:** Make the result independent of when React redraws. Keep touch ownership consistent in both `DayColumn.tsx` and `projections.tsx`.

**Non-Goals:** Do not add two-finger panning or change the separate drag handlers. No layout or shortcut changes: the counts of header rows, task properties, sidebar destinations and scroll regions stay the same.

## Decisions

1. In `useGridZoom.ts`, capture the starting scroll offset and midpoint minute with the starting scale and distance when the second touch lands. Use `minuteAtPointer` with the rendered grid top. Reuse `anchoredScrollTop` with the original offset, minute and scale and the actual new scale. Recomputing the midpoint after each redraw would follow whichever finger moved last. Using the current scroll offset with the starting scale would apply earlier changes twice.
2. Keep this snapshot for the touch pair, not in the pending update that each redraw consumes. Pass a copy to the pending correction so that lifting before the last redraw does not lose it. Discard the pair's snapshot on release, cancellation or teardown. Leave wheel, menu and Safari gesture updates independent.
3. In `habitBlock.tsx`, only another touch cancels the hold in the window listener. `noteHold` must also ignore non-touch presses, and `stillHold` must leave the hold intact on unrelated releases. Filtering the window listener alone misses events on another habit block. Retain movement, cancellation and primary-touch checks. Do not change drag safety rules in `spanDrag.ts` or `spanModel.ts`.

## Risks / Trade-offs

- Scroll limits can prevent exact placement. Keep the starting reference so reversing the pinch restores the position when reachable.
- Synthetic events cannot verify native gesture handling. Check real phones separately and record whether the browser took over the pinch.

No schema, op, storage or dependency changes. The extra numbers live only during a gesture. No migration is needed; reverting the web change restores the prior behavior.
