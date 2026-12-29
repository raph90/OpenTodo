## Why

On Day, Week and Days the grid moves only by its chevrons (and, on a phone's three-day grid, by a swipe that jumps a whole period). A trackpad's sideways scroll, Shift+wheel or a finger dragging sideways does nothing, so looking a day or two ahead means paging the whole view and losing the days just seen.

## What Changes

- The Day, Week and Days time grids scroll sideways continuously: the days before and after the period are drawn beside it, a sideways scroll slides the grid day by day past the period's edges, and it settles on whole day columns.
- When the scroll settles the view takes the first day in view as its start: the title's range, Previous and Next follow it, and the days beyond are drawn again on each side. Week then shows the seven days from that day; Today, or picking a date, brings back the week as the preference starts it.
- The hour gutter and the all-day gutter stay put while the days slide.
- The phone three-day grid's swipe that jumped a period is replaced by the same scrolling.
- The phone Week agenda (no time grid) is unchanged.

## Capabilities

### New Capabilities

### Modified Capabilities

- `time-blocking`: the Day, Week and Days grids scroll sideways through days.

## Impact

- `web/src/app/CalendarView.tsx` (the period, the drawn days around it, the settle), `web/src/app/calendar/DayColumn.tsx` (the sticky hour gutter), a new `web/src/app/calendar/scrollDays.ts` (the settle arithmetic), `web/src/lib/calendarMode.ts` (the grid width for the drawn days).
- The grid computes and draws up to three times the period's days (at most 21 columns).
- No data, op or server change.
