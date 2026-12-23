## Why

The owner wants to sort activities and measures into their own groups (Morning, Health, Work…) without bending labels to do it.

## What Changes

- New synced entity `tracker_section` (name, tab, position), and `tracker_section_id` on activities (tasks) and measures.
- The Activities and Measures tabs gain "Add section", a Group by section option (the default once a section exists), and section headers with Rename, Move up, Move down and Delete (undoable; items move to none).
- Activity and measure forms offer the section.
- MCP `list_activities` and `list_measures` give `section_id`.
- Colour and icon on a section, in the approved design, are left for later.

## Capabilities

### New Capabilities

### Modified Capabilities
- `activities`: sections on the Activities tab.
- `measures`: sections on the Measures tab.

## Impact

- `internal/sync` schema and registrations, `internal/agenttools`, web `lib/trackerSections.ts`, `app/TrackerSections.tsx`, `CategoryMenu`, the two tabs and forms, Dexie v43.
