## Why

Calendar events cannot be found from Search, though the device already caches them for the Calendar and Today.

## What Changes

- Search lists matching calendar events under Events, each series once at its next occurrence, with its day, time and calendar; found by title, location or calendar name.
- Picking an event opens its day in the Day view with its details open.
- Opening Search tops up the event cache to the server's window (30 days back, a year ahead) when that does not replace what the Calendar shows elsewhere. Nothing typed is sent.

## Capabilities

### New Capabilities

### Modified Capabilities
- `command-palette`: calendar events in search.

## Impact

`web/src/lib/eventSearch.ts` (new), `lib/calendarFeeds.ts` (`ensureSearchEvents`), `app/palette/` (entries, index, usePaletteEntities), `app/CalendarEvents.tsx` (a revealed event opens its details), the Search guide. No server change.
