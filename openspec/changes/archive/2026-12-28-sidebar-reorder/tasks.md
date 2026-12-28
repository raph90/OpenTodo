## 1. Destinations

- [x] 1.1 Add `habits`, `activities`, `goal-stats`, `goals` and `measures` as primary destinations gated by their space, after Projects; place missing ids after their default predecessor in `orderDestinations`; raise `MAX_PRIMARY_DESTINATIONS` to 13
- [x] 1.2 Remove the Habits and stats group, its fold state and `GoalsSidebar`; list the new destinations in Settings → Appearance

## 2. Dragging rows

- [x] 2.1 `useSidebarSort` hook over `beginDrag`, with a drop line
- [x] 2.2 Primary destinations drag (`moveDestinationTo`), favourites (`moveFavouriteTo`) and views (`moveViewTo`)

## 3. Group order

- [x] 3.1 Additive `user_prefs.sidebar_groups` field (op schema, generated files)
- [x] 3.2 Groups render in the stored order; headers drag, and Alt+↑/↓ move them
- [x] 3.3 Settings → Appearance lists the sections with Move up and Move down (the one-click way, drag-alternatives map)

## 4. Checks

- [x] 4.1 Tests: order helpers, drag of each kind, group order, the removed group
- [x] 4.2 Docs, changelog, fork/CHANGES.md, shots at 1280 and 390 in light and dark
