## Why

On a phone the drawer leaves out whatever the tab bar holds, so Today, Calendar and Upcoming disappear from it, and the owner reaches for them there. The space switch (Tasks, Notes, Goals, Habits) scrolls away with the sidebar, so changing space from far down a long sidebar means scrolling back up first.

## What Changes

- The phone drawer always lists Today, Calendar and Upcoming, in the user's destination order, even while the tab bar holds them. Other destinations the tab bar holds stay out of the drawer.
- The space switch is pinned with the workspace control above the sidebar's scroller, on every width, so scrolling the sidebar or the drawer never moves it. Its row keeps the scroller's scrollbar room, so it lines up with the rows below.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: "Phone drawer" lists Today, Calendar and Upcoming always; "Sidebar spaces" pins the space switch.

## Impact

- `web/src/app/sidebarDestinations.tsx`: the drawer's filter keeps Today, Calendar and Upcoming.
- `web/src/app/Sidebar.tsx`, `web/src/index.css`: the switch moves into the pinned header with its own scrollbar room.
- Presentation only: no data, ops, routes or server changes.
