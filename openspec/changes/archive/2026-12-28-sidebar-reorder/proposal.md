## Why

The owner wants one list in the sidebar: Habits, Activities, Stats, Goals and Measures sit in their own "Habits and stats" group, away from the other destinations, and the sidebar's order is fixed except for projects, labels and the primary destinations in Settings. The owner wants to put every group and every row where they want it, by dragging, on a computer and on a phone.

## What Changes

- The "Habits and stats" group goes. Habits and Activities (while the Habits space is on) and Stats, Goals and Measures (while the Goals space is on) become primary destinations, right after Projects by default, in the synced destination order like the others.
- The interface budget's limit on primary destinations rises from 8 to 13, to hold them.
- A primary destination, a favourite and a saved view drag to a new place in their group, as projects and labels already do: with a mouse once the pointer moves, on touch once the finger has held still. The order syncs: the destination order and the favourites list in the preferences row, a view's position on the view.
- The groups drag by their headers: Primary, More (where it is a group), Favourites, Projects, Labels and Views. The order is a new synced preference, `sidebar_groups`. Alt+↑ and Alt+↓ on a focused group header move it too.
- Settings → Appearance lists the new destinations in the order list.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: the Habits and stats group is removed; its destinations are primary; the groups and the rows of the sidebar are reordered by dragging.
- `appearance-preferences`: the destination order lists Habits, Activities, Stats, Goals and Measures, and it is also set by dragging in the sidebar.

## Impact

- Web: `web/src/app/Sidebar.tsx`, `sidebarDestinations.tsx`, `useSidebarGroups.ts`, `FavouritesGroup.tsx`, `goals/GoalsSidebar.tsx` (removed), `lib/appearance.ts`, `lib/favourites.ts`, `lib/views.ts`, `SidebarAppearance.tsx`, `app/budget.json`.
- Op schema: one additive `user_prefs` field, `sidebar_groups` (a string, default `""`).
- No new dependency, no server route.
