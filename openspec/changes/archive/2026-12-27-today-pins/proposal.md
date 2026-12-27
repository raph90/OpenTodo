## Why

Goals can be pinned to Today, but the other charts (stats, measures, activities, habits) can only be seen on their own tabs. A daily glance at the numbers the owner cares about means opening several screens.

## What Changes

- **Pin to Today** on the menus of a stat's, measure's, activity's, habit's and goal's page.
- Today's Goals strip becomes a Pinned strip: pinned goals as before, then the other pins with their readings and trends.
- A new synced user preference `today_pins` holds the pins. Goals keep `pinned_to_today`.

## Capabilities

### New Capabilities
- `today-pins`: pinning charts to Today and the Pinned strip.

### Modified Capabilities

## Impact

- Op schema: `user_prefs.today_pins` (string list), additive. The REST export and OpenAPI description gain it.
- Web: `lib/todayPins.ts`, `app/today/TodayPins.tsx` (also on the phone's Today, under its Habits row), `app/DashboardItems.tsx` (exports its readings), `app/goals/GoalTrackers.tsx` (goal cards shared), the five pages' menus and `app/TaskListView.tsx`.
