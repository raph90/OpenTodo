## Why
Upstream #2889 and #2892 overlap the fork’s zoom and hidden calendar events. Port their useful additions without introducing competing handlers or a second hide list. This maintenance is outside the roadmap.
## What Changes
Remember zoom per device and support Safari gestures. Restore events from Today using the shared hidden events dialog.
## Capabilities
### Modified Capabilities
- `time-blocking` remembers grid zoom.
- `today-agenda` shares event visibility.
## Impact
Local calendar preferences and the Today menu. No new sync fields or dependencies.
