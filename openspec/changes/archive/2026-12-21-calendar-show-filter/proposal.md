## Why

The owner wants to choose what the calendar shows: a busy grid of habits, repeating chores, slots and frames hides the work they are planning.

## What Changes

- A **Show** menu beside Calendars on Day, Week and Days, with checkboxes for Tasks, Repeating items, Habits, Calendar events (when a calendar is connected), Slots and Frames. Below 768 px they are items of the page's menu.
- Each choice is kept on the device and never synced. Calendar events is the existing "Show calendar events" switch.
- Hiding slots draws no slot blocks; their date-only tasks join the day lane like any other.

## Capabilities

### Modified Capabilities

- `time-blocking`: a Show menu filters the grid's kinds.

## Impact

New `web/src/lib/calendarShow.ts`, `web/src/app/calendar/CalendarShowMenu.tsx`, `useCalendarShow.ts`; `CalendarView.tsx`, `useCalendarSlots.ts` (`useSlotViews` takes `shown`). No data or server change.
