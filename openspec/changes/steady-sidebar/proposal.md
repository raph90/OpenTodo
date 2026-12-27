## Why

The sidebar changes with the screen: on Habits and Activities today's habits replace the projects, labels and views; on Stats, Goals and Measures those groups go and Active goals shows; on Notes the Notes groups replace them. The owner wants one sidebar that never changes, without the day's habits or Active goals, and a Projects entry in the main group.

## What Changes

- The sidebar shows the same destinations and groups on every screen, Notes included. Add task is on every screen.
- The Habits space's habit list and the Goals space's Active goals are removed. The Notes space's groups are removed: pinned notes sit in Favourites with the other pins and move one place among them; Today's note and Resurface move to the Notes page's menu.
- **Projects** joins the primary destinations directly under Anytime and opens All projects; the primary budget becomes eight.
- The go keys open their screens without changing the sidebar.

## Capabilities

### New Capabilities

### Modified Capabilities
- `app-shell`: Sidebar structure (Projects, budget eight), Sidebar spaces (one sidebar), Sidebar header row (Add task everywhere), Favourites group (pinned notes), Habits and stats in every space (no goal list).
- `keyboard-shortcuts`: Go keys no longer choose a sidebar space.
- `notes-resurface`: Resurface opens from the Notes page's menu.

## Impact

Web only. `web/src/app/Sidebar.tsx`, `sidebarDestinations.tsx`, `goals/GoalsSidebar.tsx`, `lib/sidebarSpace.ts`, `lib/favourites.ts`, `notes/NotesPage.tsx`, `budget.json`; `goals/ActiveGoals.tsx`, `habits/HabitsSidebar.tsx` and `notes/NotesSidebar.tsx` are deleted. No data change: the device's stored space key is no longer read.
