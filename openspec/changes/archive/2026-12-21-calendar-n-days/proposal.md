## Why

The owner wants to see a chosen number of days on the time grid, from 2 to 7: Day is too narrow and Week too wide for a few days' planning.

## What Changes

- A **Days** range in the Calendar's range switch, between Week and Month, at `/days[/YYYY-MM-DD]`.
- Days shows the time grid for 2 to 7 consecutive days starting on the anchor day (today by default), 3 by default.
- The count is chosen in the page's ⋯ menu ("Days shown: 2" to "7"), kept on the device and never synced, as Month's months shown.
- Previous and Next step by the count; switching ranges keeps the anchor day; the sidebar's Calendar item remembers Days as the last mode.

## Capabilities

### Modified Capabilities

- `time-blocking`: a Days range beside Day and Week.

## Impact

`web/src/lib/calendarMode.ts` (`days` mode, `daysShown`), `web/src/app/router.ts`, `CalendarRange.tsx`, `CalendarView.tsx`, `Shell.tsx`, `screens.ts`, `panel.ts`, `tabBarTabs.ts`, `sidebarDestinations.tsx`, `ShortcutHelp.tsx`, `combinedViews.ts`. No data or server change.
