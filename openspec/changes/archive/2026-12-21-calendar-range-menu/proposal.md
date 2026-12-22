## Why

The owner finds the range controls poor: six buttons side by side on desktop, and Days's count hidden in the page's ⋯ menu as six "Days shown: N" items. They asked for one dropdown of the views, where choosing Days takes a typed number.

## What Changes

- At every width the range switch is one menu button named after the view ("Week", or "5 days" in Days) that lists Day, Week, Days, Month, Quarter and Plan. Below 768 px it already was; from 768 px it replaces the row of six buttons.
- Choosing Days keeps the menu open and shows a number field under it, focused, holding the count. A whole number from 2 to 7 applies as it is typed; Enter closes the menu; anything else is not applied and reverts on leaving the field.
- The "Days shown: N" items leave the page's ⋯ menu.

## Capabilities

### Modified Capabilities

- `time-blocking`: the Days range's count is typed in the range menu.

## Impact

`web/src/app/CalendarRange.tsx`, `web/src/app/CalendarView.tsx`, the calendar tests (a shared `calendarRange.testkit.tsx`). No data or server change.
